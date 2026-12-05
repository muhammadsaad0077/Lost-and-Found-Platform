# lumen data schema

Database: MongoDB. The application uses Mongoose. These are the collections.

## users
| Field | Type | Rules |
| --- | --- | --- |
| name | string | 2 to 80 characters |
| email | string | unique, stored in lowercase |
| passwordHash | string | bcrypt, never returned to the client |
| phone | string | optional, at most 24 characters |
| role | string | user or admin |
| active | boolean | inactive accounts cannot sign in |
| createdAt, updatedAt | date | automatic |

## items
| Field | Type | Rules |
| --- | --- | --- |
| type | string | lost or found |
| title | string | 3 to 80 characters |
| description | string | 20 to 2000 characters |
| category | string | one of the ten categories |
| color, brand, distinctiveMarks | string | optional |
| location | string | required |
| eventDate | date | not in the future, not older than five years |
| privateHint | string | never sent to Gemini |
| images | array | at most 3. Each has url, publicId, storage |
| status | string | lost: open, under_review, matched, returned, closed. found: unclaimed, matched, returned, closed |
| outcome | string | empty, found, or returned |
| reporter | ObjectId | the account that filed it |
| matchedWith | ObjectId | the other report, after a lumen |
| matchScore | number | the score that caused the lumen, if a model produced one |
| matching | object | queued, running, completed, or failed, plus a message |
| seedKey | string | only on sample rows |

## matchreviews
| Field | Type | Rules |
| --- | --- | --- |
| lostItem, foundItem | ObjectId | the pair |
| score | number | 0 to 10, or empty for a hand link |
| reasoning, matchedAttributes, conflictingAttributes | text | from the model |
| decision | string | pending, auto_matched, approved, rejected, superseded |
| source | string | gemini, gemini_vision, admin, or recorded |
| imageUsed | boolean | true only when one photo was sent |

## notifications
recipient, kind, title, body, item, readAt, emailDelivered.

## auditlogs
actor, action, entityType, entityId, detail, createdAt.

Sample rows live in `database/sample-data.json` and are loaded by `source/server/src/seed.js`.
