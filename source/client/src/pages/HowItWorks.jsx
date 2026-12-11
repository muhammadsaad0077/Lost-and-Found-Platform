import { ScoreBands } from '../components/Pieces';

export function HowItWorks() {
  return (
    <div className="page narrow prose">
      <p className="eyebrow">The rule, in the open</p>
      <h1>How a report becomes a reunion</h1>
      <p>
        When you file a missing item, lumen compares it with found reports. When you file a found item, lumen compares it with missing reports.
        A person is never compared with their own report. Contact details and the private hint are not sent to the model.
      </p>
      <ScoreBands />
      <h2>One photo</h2>
      <p>
        If the model can read an image, lumen attaches a single photo: the first photo on the new report.
        If that report has no photo, the first photo on the other report is used instead. A second photo is never added to the same request.
        A photo stored only on this computer is skipped, and the written details are compared on their own.
      </p>
      <h2>If the model does not answer</h2>
      <p>
        A timeout, a refusal, or a missing API key does not invent a score. The report stays in the state it already had, and you get a notice that the comparison is waiting.
        A moderator can run it again. A moderator can also link two reports by hand when the model missed them.
      </p>
      <h2>When two scores are both above 8</h2>
      <p>
        Automatic reunion happens only when a single pair is above 8. If two pairs both score that high, both wait for a moderator, so two people are not told they own the same object.
      </p>
      <h2>After a reunion</h2>
      <p>
        Both people can see each other’s name and contact details. Either person can mark the item returned once it has changed hands.
      </p>
    </div>
  );
}
