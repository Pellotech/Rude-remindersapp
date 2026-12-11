// ─────────────────────────────────────────────────────────────────────────────
// Attachment clean-up: we are not a photo storage app.
//
//  • A photo or video is kept only until its reminder has been delivered (plus a
//    short grace period so it can still be seen when the notification is opened).
//    After that the file is deleted from disk, the reminder's attachment list is
//    emptied and the upload is removed from the user's storage count.
//  • A photo shared by several days of a repeating reminder is kept until the
//    LAST of those days has passed.
//  • Files that no reminder uses any more (reminder deleted, upload never
//    attached) are removed after 24 hours.
//
// Only files named like an upload (see UPLOADED_FILE in server/index.ts) are
// ever touched; the rest of the folder is left alone.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import { db } from "../db";

const UPLOAD_DIR = path.join(process.cwd(), "attached_assets");
const UPLOADED_FILE = /^\d{13}-[0-9a-f]{1,16}\.(jpe?g|png|gif|webp|heic|heif|mp4|mov|m4v|webm|m4a|mp3|ogg|wav|aac|weba)$/i;
const GRACE_HOURS = Number(process.env.ATTACHMENT_GRACE_HOURS) >= 0 && process.env.ATTACHMENT_GRACE_HOURS ? Number(process.env.ATTACHMENT_GRACE_HOURS) : 3;
const ORPHAN_HOURS = 24;

const rowsOf = (r: any): any[] => (Array.isArray(r) ? r : r?.rows ?? []);
const nameOf = (url: string) => {
  try {
    return decodeURIComponent(url.split("?")[0].split("#")[0].split("/").pop() || "");
  } catch {
    return "";
  }
};

async function removeFile(name: string): Promise<boolean> {
  if (!UPLOADED_FILE.test(name)) return false;
  try {
    await fs.promises.unlink(path.join(UPLOAD_DIR, name));
  } catch (err: any) {
    if (err?.code !== "ENOENT") {
      console.warn("[attachments] could not delete", name, err?.message || err);
      return false;
    }
  }
  try {
    await db.execute(sql`DELETE FROM upload_log WHERE filename = ${name}`);
  } catch {
    /* the log table may not exist yet */
  }
  return true;
}

export async function sweepAttachments(): Promise<{ delivered: number; orphans: number }> {
  let delivered = 0;
  let orphans = 0;
  try {
    // 1. delivered reminders: delete their files unless a later day still needs them
    const cutoff = new Date(Date.now() - GRACE_HOURS * 3600_000).toISOString();
    const due = rowsOf(
      await db.execute(sql`
        SELECT DISTINCT unnest(attachments) AS url
        FROM reminders
        WHERE cardinality(attachments) > 0 AND scheduled_for < ${cutoff}::timestamp`),
    );
    for (const { url } of due) {
      if (!url) continue;
      const stillNeeded = rowsOf(
        await db.execute(sql`
          SELECT 1 FROM reminders
          WHERE scheduled_for >= ${cutoff}::timestamp AND ${url} = ANY(attachments)
          LIMIT 1`),
      );
      if (stillNeeded.length) continue;
      await removeFile(nameOf(String(url)));
      await db.execute(sql`
        UPDATE reminders SET attachments = array_remove(attachments, ${url})
        WHERE ${url} = ANY(attachments)`);
      delivered++;
    }

    // 2. leftovers: uploads no reminder refers to any more
    const used = new Set<string>();
    for (const r of rowsOf(await db.execute(sql`SELECT DISTINCT unnest(attachments) AS url FROM reminders WHERE cardinality(attachments) > 0`))) {
      used.add(nameOf(String(r.url)));
    }
    // a voice note still waiting to be emailed must not be swept
    try {
      for (const r of rowsOf(await db.execute(sql`SELECT voice_url AS url FROM creator_messages WHERE voice_url IS NOT NULL AND kind = 'email' AND status IN ('scheduled', 'sending', 'pending_approval')`))) {
        used.add(nameOf(String(r.url)));
      }
    } catch {
      /* the table may not exist yet */
    }
    for (const r of rowsOf(await db.execute(sql`SELECT profile_image_url AS url FROM users WHERE profile_image_url IS NOT NULL`))) {
      used.add(nameOf(String(r.url)));
    }
    const old = Date.now() - ORPHAN_HOURS * 3600_000;
    let files: string[] = [];
    try {
      files = await fs.promises.readdir(UPLOAD_DIR);
    } catch {
      /* no folder, nothing to do */
    }
    for (const f of files) {
      if (!UPLOADED_FILE.test(f) || used.has(f)) continue;
      try {
        const st = await fs.promises.stat(path.join(UPLOAD_DIR, f));
        if (st.mtimeMs < old && (await removeFile(f))) orphans++;
      } catch {
        /* gone already */
      }
    }
    if (delivered || orphans) console.log(`🧹 Attachments: removed ${delivered} delivered, ${orphans} unused file(s)`);
  } catch (err) {
    console.warn("[attachments] sweep failed:", err instanceof Error ? err.message : err);
  }
  return { delivered, orphans };
}

export function startAttachmentSweeper() {
  setTimeout(sweepAttachments, 60_000); // a minute after start
  setInterval(sweepAttachments, 60 * 60 * 1000); // then hourly
}
