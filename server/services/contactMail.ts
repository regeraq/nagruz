import { pool } from "../db";
import { escapeHtml } from "../security";
import { fileService } from "./files";
import { getEmailProviderStatus, sendEmailWithAttachment } from "./email";

type Job = { id: string; name: string; email: string; phone: string; company: string; message: string; mail_attempts: number };

const provider = getEmailProviderStatus().provider;
const transport = provider === "yandex" || provider === "resend" ? sendEmailWithAttachment : undefined;

export async function sendNextContactMail(send = transport) {
  // A lease prevents two processes from picking up the same submission.
  const { rows: [job] } = await pool.query<Job>(`
    UPDATE contact_submissions SET mail_status='sending', mail_attempts=mail_attempts+1,
      mail_next_at=now()+interval '5 minutes'
    WHERE id=(SELECT id FROM contact_submissions WHERE mail_next_at<=now()
      ORDER BY mail_next_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id,name,email,phone,company,message,mail_attempts`);
  if (!job) return false;
  const to = process.env.OWNER_EMAIL;
  let status = "disabled";
  if (to && send) {
    try {
      const files = await fileService.getFilesByProposalId(job.id);
      const html = [
        ["Заявка", job.id], ["Контакт", job.name], ["Организация", job.company],
        ["Телефон", job.phone], ["Почта", job.email], ["Запрос", job.message],
      ].map(([label, value]) => `<p><b>${label}</b> ${escapeHtml(value || "—").replace(/\n/g, "<br>")}</p>`).join("");
      const attachments = await Promise.all(files.map(async file => ({
        filename: file.fileName, contentType: file.mimeType, content: (await fileService.getFileContent(file)).split(",").pop()!,
      })));
      const result = await send({
        to, reply_to: job.email, subject: `VoltKeeper · заявка №${job.id}`, html, attachments,
      });
      status = result.success ? "accepted" : "failed";
    } catch {
      status = "failed";
    }
  }
  const retry = status === "failed" && job.mail_attempts < 4;
  if (status === "failed") console.error("[contact-mail]", job.id, job.mail_attempts);
  await pool.query(`UPDATE contact_submissions SET mail_status=$2, mail_next_at=$3
    WHERE id=$1 AND mail_attempts=$4`, [job.id, retry ? "retry" : status,
    retry ? new Date(Date.now() + 60_000 * 5 ** (job.mail_attempts - 1)) : null, job.mail_attempts]);
  return true;
}

let busy = false;
export async function drainContactMail() {
  if (busy) return;
  busy = true;
  try {
    for (let n = 0; n < 10; n++) if (!(await sendNextContactMail())) break;
  } catch {
    console.error("[contact-mail] Очередь уведомлений недоступна");
  } finally {
    busy = false;
  }
}
