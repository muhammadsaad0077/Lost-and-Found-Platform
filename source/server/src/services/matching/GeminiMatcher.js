const { AppError } = require('../../utils/AppError');
const { logger } = require('../../logger');
const { config } = require('../../config');
const { SYSTEM_PROMPT, buildUserPrompt } = require('./prompts');
const { parseMatcherResponse } = require('./responseParser');
const { isPublicImageUrl } = require('./imageSelection');

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertReport(report, label) {
  if (!report || typeof report !== 'object') {
    throw new AppError(`The ${label} report was not provided to the matcher.`, 422);
  }
  for (const field of ['title', 'description', 'category']) {
    if (!String(report[field] || '').trim()) {
      throw new AppError(`The ${label} report is missing ${field}, so it cannot be compared.`, 422);
    }
  }
}

function sniffMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

function readContent(payload) {
  const parts = payload && payload.candidates && payload.candidates[0] && payload.candidates[0].content
    ? payload.candidates[0].content.parts
    : null;
  if (Array.isArray(parts)) {
    const text = parts
      .filter((part) => part && typeof part.text === 'string' && part.thought !== true)
      .map((part) => part.text)
      .join('\n')
      .trim();
    if (text) return text;
  }
  throw new AppError('The comparison service returned an unexpected body.', 502);
}

class GeminiMatcher {
  constructor(options = {}) {
    this.apiKey = options.apiKey !== undefined ? options.apiKey : config.geminiApiKey;
    this.model = options.model || config.geminiModel;
    this.baseUrl = options.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
    this.fetchImpl = options.fetchImpl || fetch;
    this.timeoutMs = options.timeoutMs || 30000;
  }

  async compare(lost, found, options = {}) {
    assertReport(lost, 'lost');
    assertReport(found, 'found');
    if (!this.apiKey) {
      const error = new AppError('The Gemini API key is not configured, so no score was given.', 503);
      error.code = 'GEMINI_UNAVAILABLE';
      throw error;
    }
    const userText = buildUserPrompt(lost, found);
    const imageUrl = options.imageUrl || '';
    const imageOk = Boolean(imageUrl) && isPublicImageUrl(imageUrl);
    let image = null;

    if (imageUrl && !imageOk) {
      logger.warn('Skipping the photo because it is not on a public https address. Text details will be compared.', {
        reason: 'image_not_public_https',
      });
    }

    if (imageOk) {
      image = await this.loadImage(imageUrl);
      if (!image) {
        logger.warn('Skipping the photo because it could not be downloaded. Text details will be compared.', {
          reason: 'image_download_failed',
        });
      }
    }

    if (image) {
      try {
        const raw = await this.complete({
          parts: [
            { text: userText },
            { inlineData: { mimeType: image.mimeType, data: image.data } },
          ],
          jsonMode: true,
        });
        const parsed = parseMatcherResponse(raw);
        return { ...parsed, source: 'gemini_vision', imageUsed: true, imageSkippedReason: '' };
      } catch (error) {
        logger.warn('Image comparison failed. Retrying with the written details only.', { message: error.message });
      }
    }

    const raw = await this.complete({
      parts: [{ text: userText }],
      jsonMode: true,
    });
    const parsed = parseMatcherResponse(raw);
    let imageSkippedReason = '';
    if (imageUrl && !imageOk) imageSkippedReason = 'The photo is not on a public https address.';
    else if (imageUrl && !image) imageSkippedReason = 'The photo could not be downloaded.';
    else if (imageUrl) imageSkippedReason = 'Image comparison was unavailable.';
    return {
      ...parsed,
      source: 'gemini',
      imageUsed: false,
      imageSkippedReason,
    };
  }

  async loadImage(url) {
    let response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 15000)),
      });
    } catch (_error) {
      return null;
    }
    if (!response || !response.ok) return null;
    if (response.url && !isPublicImageUrl(response.url)) return null;
    let buffer;
    try {
      buffer = Buffer.from(await response.arrayBuffer());
    } catch (_error) {
      return null;
    }
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) return null;
    const headerType = response.headers && typeof response.headers.get === 'function'
      ? String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
      : '';
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const mimeType = allowed.includes(headerType) ? headerType : sniffMime(buffer);
    if (!mimeType) return null;
    return { mimeType, data: buffer.toString('base64') };
  }

  async complete({ parts, jsonMode }) {
    let lastError;
    let useJson = Boolean(jsonMode);
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        return await this.once({ parts, jsonMode: useJson });
      } catch (error) {
        lastError = error;
        if (useJson && error.status === 400) {
          useJson = false;
          continue;
        }
        const retryable = error.status === 429 || (error.status >= 500 && error.status !== 502);
        if (!retryable || attempt === 2) break;
        await delay(400 * attempt);
      }
    }
    throw lastError;
  }

  async once({ parts, jsonMode }) {
    const generationConfig = {
      maxOutputTokens: 1024,
      thinkingConfig: { thinkingLevel: 'minimal' },
    };
    if (jsonMode) generationConfig.responseMimeType = 'application/json';
    const body = {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts }],
      generationConfig,
    };
    const endpoint = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;
    let response;
    try {
      response = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const wrapped = new AppError('The comparison service could not be reached.', 504);
      wrapped.status = 504;
      wrapped.cause = error;
      throw wrapped;
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload && payload.error && payload.error.message
        ? String(payload.error.message).slice(0, 240)
        : 'The comparison service rejected the request.';
      const wrapped = new AppError(message, response.status === 429 ? 429 : 502);
      wrapped.status = response.status;
      throw wrapped;
    }
    return readContent(payload);
  }
}

module.exports = { GeminiMatcher };
