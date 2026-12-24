"use client";

// Stories in the side panel: post a new one, or keep, hide and delete one that is up.
import { useEffect, useState } from "react";
import { STORY_HIGHLIGHTS, storyHighlightCategory, type StoryHighlight, type StoryView } from "@autodeck/core";
import { formatDateTime } from "../lib/format";
import { Named, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const MAX_MB = 50;
export const badStoryFile = (f: Pick<File, "type" | "size">) => !/^(image\/(jpeg|png|webp)|video\/mp4)$/.test(f.type) || f.size > MAX_MB * 1024 * 1024;

/** "5 h left" while it is up, "Over" after its day. */
export function storyLeft(s: Pick<StoryView, "expiresAt">, now = Date.now()): string {
  const left = Date.parse(s.expiresAt) - now;
  return left <= 0 ? "Over" : left >= 3600e3 ? `${Math.floor(left / 3600e3)} h left` : `${Math.max(1, Math.floor(left / 60e3))} min left`;
}

export function StoryMedia({ s, whole }: { s: StoryView; whole?: boolean }) {
  return s.mediaType === "video"
    ? <video className="of-photo" src={s.url} muted={!whole} controls={!!whole} playsInline preload="metadata" />
    : <img className="of-photo" src={s.url} alt={s.caption ?? "Story"} loading="lazy" decoding="async" />;
}

/** A picture of a file just chosen. */
export function Chosen({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  if (!url) return null;
  return file.type.startsWith("video/") ? <video className="of-photo" src={url} muted playsInline preload="metadata" /> : <img className="of-photo" src={url} alt="Chosen photo" />;
}

export type NewStory = { file: File; caption: string; highlightTitle: StoryHighlight | "" };
export function AddStoryPanel({ open, onClose, post }: { open: boolean; onClose: () => void; post: (s: NewStory) => Promise<unknown> }) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [keep, setKeep] = useState<StoryHighlight | "">("");
  const { busy, said, run } = useSaving();
  const bad = !!file && badStoryFile(file);
  const send = () => { if (file && !bad && !busy) void run(() => post({ file, caption: caption.trim(), highlightTitle: keep }), "Posted.").then((ok) => { if (ok) { setFile(null); setCaption(""); setKeep(""); onClose(); } }); };
  return (
    <SidePanel open={open} title="New story" sub="On the customer Home" onClose={onClose} foot={<button type="button" className="of-go" disabled={busy || !file || bad} onClick={send}>{busy ? "Posting" : "Post it"}</button>}>
      <div className="of-write of-write--wide">
        <div className="of-photo-pick">
          {file && !bad ? <Chosen file={file} /> : null}
          <label className="of-btn of-file">{file ? "Choose another" : "Choose a photo or video"}<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" aria-label="Photo or video" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          {bad ? <p className="of-error" role="alert">Use a JPG, PNG, WebP or MP4 under {MAX_MB} MB.</p> : null}
        </div>
        <Named name="One line, if you like"><input className="of-field" value={caption} maxLength={200} disabled={busy} onChange={(e) => setCaption(e.target.value)} /></Named>
        <Sec title="How long">
          <div className="of-seg of-seg--wide" role="group" aria-label="How long"><button type="button" disabled={busy} aria-pressed={!keep} onClick={() => setKeep("")}>One day</button><button type="button" disabled={busy} aria-pressed={!!keep} onClick={() => setKeep(keep || STORY_HIGHLIGHTS[0])}>Keep it</button></div>
        </Sec>
        {keep ? <Sec title="Keep it under"><KeepUnder value={keep} disabled={busy} onPick={setKeep} /></Sec> : null}
        <Said said={said} />
      </div>
    </SidePanel>
  );
}

function KeepUnder({ value, disabled, onPick }: { value: StoryHighlight | "" | null; disabled: boolean; onPick: (h: StoryHighlight) => void }) {
  return <div className="of-picks of-picks--wrap" role="group" aria-label="Keep it under">{STORY_HIGHLIGHTS.map((h) => <button key={h} type="button" className="of-chip" disabled={disabled} aria-pressed={value === h} onClick={() => onPick(h)}>{h}</button>)}</div>;
}

export function StoryPanel(p: { story: StoryView | null; open: boolean; onClose: () => void; keep: (s: StoryView, under: StoryHighlight | null) => Promise<unknown>; hide: (s: StoryView) => Promise<unknown>; remove: (s: StoryView) => Promise<unknown> }) {
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useSaving();
  const s = p.story;
  if (!s) return null;
  const under = s.pinned ? storyHighlightCategory(s.highlightTitle) : null;
  return (
    <SidePanel open={p.open} title={s.caption || (s.mediaType === "video" ? "Video" : "Photo")} sub={`${formatDateTime(s.createdAt)}, ${s.hidden ? "hidden" : under ? `kept under ${under}` : storyLeft(s).toLowerCase()}`} onClose={p.onClose}>
      <div className="of-story-whole"><StoryMedia s={s} whole /></div>
      <Said said={said} />
      <Sec title="Keep it under"><KeepUnder value={under} disabled={busy} onPick={(h) => void run(() => p.keep(s, under === h ? null : h), under === h ? "No longer kept." : `Kept under ${h}.`)} /></Sec>
      <Rows>
        <Row onPress={() => { if (!busy) void run(() => p.hide(s), s.hidden ? "Customers see it again." : "Hidden from customers."); }} title={s.hidden ? "Hidden from customers" : "Customers can see it"} end={s.hidden ? "Show" : "Hide"} />
        {sure
          ? <Row onPress={() => { if (!busy) void run(() => p.remove(s), "Deleted.").then((ok) => { if (ok) p.onClose(); }); }} title="Delete it for good?" sub="The file goes too. Hide keeps it." end="Yes, delete" tone="late" />
          : <Row onPress={() => setSure(true)} title="Delete this story" end="Delete" />}
      </Rows>
    </SidePanel>
  );
}
