import { Resend } from 'resend'

const FROM = process.env.EMAIL_FROM ?? 'shelves@yourstudio.org'
const STUDIO = process.env.NEXT_PUBLIC_STUDIO_NAME ?? 'Pottery Studio'

function getResend() {
  return new Resend(process.env.RESEND_API_KEY)
}

export async function sendClaimConfirmation({
  to, name, slotId, mate,
}: { to: string; name: string; slotId: string; mate?: string }) {
  const shelf = mate ? `${slotId} + ${mate} (full)` : slotId
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `Your shelf ${shelf} is reserved — ${STUDIO}`,
    html: `
      <p>Hi ${name},</p>
      <p>You've successfully claimed shelf <strong>${shelf}</strong> at ${STUDIO}.</p>
      <p>To vacate your shelf in the future, scan the QR code on the shelf and enter your phone's last 4 digits.</p>
      <p>Happy potting!</p>
    `,
  })
}

export async function sendVacateConfirmation({
  to, name, slotId,
}: { to: string; name: string; slotId: string }) {
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `Shelf ${slotId} vacated — ${STUDIO}`,
    html: `
      <p>Hi ${name},</p>
      <p>Your shelf <strong>${slotId}</strong> has been vacated. Thanks for keeping things tidy!</p>
      <p>You can claim a new shelf any time by scanning a QR code.</p>
    `,
  })
}

export async function sendLapsedWarning({
  to, name, slotId,
}: { to: string; name: string; slotId: string }) {
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `Action required: renew your membership or clear your shelf — ${STUDIO}`,
    html: `
      <p>Hi ${name},</p>
      <p>Your membership has expired. You have <strong>5 days</strong> to either:</p>
      <ul>
        <li><strong>Renew your membership</strong> to keep shelf <strong>${slotId}</strong>, or</li>
        <li><strong>Remove your items</strong> and vacate the shelf yourself.</li>
      </ul>
      <p>If no action is taken within 5 days, your shelf will be cleared by ${STUDIO} staff.</p>
      <p>If you have any questions, please reach out to us directly.</p>
      <p>— ${STUDIO}</p>
    `,
  })
}

export async function sendAuditReport({
  csvContent,
  checked,
  active,
  date,
  recipients,
}: { csvContent: string; checked: number; active: number; date: string; recipients: string[] }) {
  if (!recipients.length) return

  const inactive = checked - active
  await getResend().emails.send({
    from: FROM,
    to: recipients,
    subject: `Shelf Audit Report — ${date} — ${STUDIO}`,
    html: `
      <p>Hello,</p>
      <p>The shelf audit for ${date} has completed.</p>
      <ul>
        <li><strong>Members checked:</strong> ${checked}</li>
        <li><strong>Active:</strong> ${active}</li>
        <li><strong>Inactive / Lapsed:</strong> ${inactive}</li>
      </ul>
      <p>The full shelf roster is attached as a CSV spreadsheet.</p>
      <p>— ${STUDIO}</p>
    `,
    attachments: [
      {
        filename: `shelf-audit-${date}.csv`,
        content: Buffer.from(csvContent, 'utf-8'),
      },
    ],
  })
}

export async function sendExportReport({
  csvContent, date, recipients,
}: { csvContent: string; date: string; recipients: string[] }) {
  if (!recipients.length) return
  await getResend().emails.send({
    from: FROM,
    to: recipients,
    subject: `Shelf Roster Export — ${date} — ${STUDIO}`,
    html: `
      <p>Hello,</p>
      <p>Your scheduled shelf roster export for ${date} is attached.</p>
      <p>— ${STUDIO}</p>
    `,
    attachments: [{ filename: `shelf-roster-${date}.csv`, content: Buffer.from(csvContent, 'utf-8') }],
  })
}

export async function sendLapsedNotice({
  to, name, slotId,
}: { to: string; name: string; slotId: string }) {
  await getResend().emails.send({
    from: FROM,
    to,
    subject: `Your shelf has been released — ${STUDIO}`,
    html: `
      <p>Hi ${name},</p>
      <p>Your membership has lapsed, so shelf <strong>${slotId}</strong> has been released.</p>
      <p>Renew your membership to claim a shelf again.</p>
    `,
  })
}
