import { createContext, useContext, useEffect, useRef, useState } from "react";
import "./capture.css";
import { pictures } from "./pictures";
import { SAMPLE_CLIP_URL } from "../capture/media-store.ts";
import { useMediaNotice } from "../capture/MediaNotice.tsx";
import { clearMediaAcknowledgement, hasMediaAcknowledgement } from "../capture/media-notice.ts";

// Sandbox media never shares the older demo database. References are scoped to the
// signed-in account, but browser storage is unencrypted. Use a single-user device.
export const MediaScope = createContext("sample");
const prefix = (scope: string) => "jkr/v1/" + encodeURIComponent(scope) + "/";
function transaction<T>(action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("jkr-training-media", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("captures");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction("captures", "readwrite");
        const result = action(tx.objectStore("captures"));
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = tx.onerror = () => reject(tx.error);
      } catch (e) { reject(e); }
      finally { db.close(); }
    };
  });
}
export async function deleteCapture(ref: string) {
  if (!ref.startsWith("jkr/v1/")) throw Error("Unrecognized attachment");
  await transaction(s => s.delete(ref));
}
export async function clearCaptures(scope: string) {
  const p = prefix(scope);
  await transaction(s => s.delete(IDBKeyRange.bound(p, p + "\uffff")));
  clearMediaAcknowledgement(scope);
}
export async function saveCapture(blob: Blob, scope: string, accept: "photo"|"both") {
  const video = /^video\/(mp4|webm|quicktime|x-m4v|3gpp)(;|$)/i.test(blob.type);
  const photo = /^image\/(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(blob.type);
  if (!photo && !(video && accept==="both")) throw Error(accept==="both" ? "Use a photo or an MP4, MOV or WebM video." : "Choose a photo, such as a JPEG or PNG.");
  if (blob.size === 0) throw Error("This file is empty. Choose another.");
  const max = video ? 50 : 15;
  if (blob.size > max * 1024 * 1024) throw Error("Please choose a " + (video ? "clip" : "photo") + " under " + max + " MB.");
  const ref = prefix(scope) + (video ? "clip/" : "photo/") + crypto.randomUUID();
  try { await transaction(s => s.add(blob, ref)); }
  catch { throw Error("No room to save this here. Check browser storage or try a smaller file."); }
  return ref;
}

export function MediaPreview({mediaRef}: {mediaRef: string}) {
  const scope = useContext(MediaScope);
  const [url,setUrl] = useState("");
  const [failed,fail] = useState(false);
  useEffect(() => {
    let active = true, src = "";
    setUrl(""); fail(false);
    if (!mediaRef.startsWith(prefix(scope))) { fail(true); return; }
    void transaction<Blob>(s => s.get(mediaRef)).then(blob => {
      if (!active) return;
      if (!(blob instanceof Blob)) { fail(true); return; }
      src = URL.createObjectURL(blob);
      setUrl(src);
    }).catch(() => { if (active) fail(true); });
    return () => { active = false; if (src) URL.revokeObjectURL(src); };
  }, [mediaRef,scope]);
  if (!mediaRef.startsWith(prefix(scope))) return <span>Attachment unavailable</span>;
  if (failed) return <span className="jk-unavailable">Preview unavailable.{url && <> <a href={url} download>Save a copy</a></>}</span>;
  if (!url) return <span role="status">Opening…</span>;
  return mediaRef.includes("/clip/") ?
    <video className="jk-media" aria-label="Your recorded clip" src={url} playsInline preload="metadata" controls onError={() => fail(true)} /> :
    <img className="jk-media" src={url} alt="Your saved photo" loading="lazy" onError={() => fail(true)} />;
}

type CaptureProps = {value: string[]; onChange:(refs:string[])=>void; accept:"photo"|"both"; label:string};
type Mode = "photo" | "video";
export default function Capture({value,onChange,accept,label}: CaptureProps) {
  const scope = useContext(MediaScope);
  const privacy = useMediaNotice(scope);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [camera,setCamera] = useState<Mode|null>(null);
  const [started,setStarted] = useState(false);
  const [seconds,setSeconds] = useState(0);
  const [confirm,setConfirm] = useState("");
  const player = useRef<HTMLVideoElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const nativeVideo = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream|null>(null);
  const recorder = useRef<MediaRecorder|null>(null);
  const interval = useRef<number|undefined>(undefined);
  const mounted = useRef(false);
  const generation = useRef(0);
  const latest = useRef({value,onChange});
  latest.current = {value,onChange};
  function free() {
    generation.current++;
    window.clearInterval(interval.current);
    const rec = recorder.current;
    if (rec) {
      rec.onstop = rec.ondataavailable = rec.onerror = null;
      if (rec.state !== "inactive") rec.stop();
    }
    recorder.current = null;
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current = null;
    if (player.current) player.current.srcObject = null;
  }
  function cancel() {
    free(); setCamera(null); setStarted(false); setSeconds(0); setBusy(false);
  }
  useEffect(() => {
    mounted.current = true;
    const away = () => { if (document.hidden && stream.current) {
      if (recorder.current?.state === "recording") recorder.current.stop();
      else if (!recorder.current) cancel();
    } };
    document.addEventListener("visibilitychange",away);
    return () => { mounted.current = false; free(); document.removeEventListener("visibilitychange",away); };
  }, []);
  async function save(blob: Blob) {
    setBusy(true); setError("");
    try {
      const ref = await saveCapture(blob, scope, accept);
      if (!mounted.current) { await deleteCapture(ref); return; }
      latest.current.onChange([...latest.current.value,ref]);
    } catch (e) { setError(e instanceof Error ? e.message : "That didn't save. Please try again."); }
    finally { setBusy(false); }
  }
  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    // The browser picker can outlive a reset. Never hold on to an unacknowledged file.
    if (!hasMediaAcknowledgement(scope)) {
      e.currentTarget.value = "";
      setError("Choose Photo, Record or Upload to review your privacy settings first.");
      return;
    }
    const file = e.target.files?.[0]; e.target.value = "";
    if (file) void save(file);
  }
  async function example(video:boolean) {
    if (scope!=="sample" || busy) return;
    setBusy(true);
    try {
      const src = video ? SAMPLE_CLIP_URL : /meal/i.test(label) ? pictures.meal : pictures.gym;
      if (src.startsWith("data:")) {
        const payload=atob(src.slice(src.indexOf(",")+1));
        await save(new Blob([Uint8Array.from(payload,c=>c.charCodeAt(0))],{type:video?"video/webm":"image/jpeg"}));
      } else if (src.startsWith("/") && !src.startsWith("//")) {
        const response=await fetch(src,{mode:"same-origin"});
        if (!response.ok) throw Error();
        await save(await response.blob());
      } else throw Error();
    } catch { setError("Couldn’t open this sample. Choose a file from your device instead."); }
    finally { setBusy(false); }
  }
  async function open(mode: Mode) {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || (mode==="video" && !window.MediaRecorder)) {
      (mode==="photo" ? native : nativeVideo).current?.click();
      return;
    }
    setBusy(true);
    const current = ++generation.current;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: {ideal:"environment"}, width:{ideal:1280}, height:{ideal:720} },
        audio: mode==="video",
      });
      if (!mounted.current || current !== generation.current) { s.getTracks().forEach(t=>t.stop()); return; }
      if (document.hidden) { s.getTracks().forEach(t=>t.stop()); setBusy(false); return; }
      stream.current = s;
      setBusy(false); setCamera(mode);
    } catch {
      if (current===generation.current) {
        cancel(); setError(mode==="video" ? "Allow camera and microphone access, or choose a recorded video." : "Allow camera access, or choose a saved photo.");
      }
    }
  }
  useEffect(() => {
    if (camera && player.current && stream.current) player.current.srcObject = stream.current;
  }, [camera]);
  function still() {
    const v = player.current;
    if (!v?.videoWidth) { setError("Wait for the camera preview, then try again."); return; }
    const canvas = document.createElement("canvas");
    canvas.width=v.videoWidth; canvas.height=v.videoHeight;
    canvas.getContext("2d")?.drawImage(v,0,0);
    cancel(); setBusy(true);
    canvas.toBlob(blob => {
      if (!mounted.current) return;
      if (blob) void save(blob);
      else { setBusy(false); setError("Try taking another photo."); }
    },"image/jpeg",.9);
  }
  function record() {
    if (!stream.current) return;
    try {
      const rec = new MediaRecorder(stream.current,{videoBitsPerSecond:1800000});
      recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
      rec.onerror=()=>{ cancel(); setError("Recording stopped unexpectedly. Try recording in your camera app."); };
      rec.onstop=()=>{
        const clip = new Blob(chunks,{type:rec.mimeType || chunks[0]?.type || "video/webm"});
        cancel(); void save(clip);
      };
      rec.start(1000);
      const time = Date.now();
      interval.current = window.setInterval(()=>{
        const elapsed = Math.floor((Date.now()-time)/1000);
        setSeconds(elapsed);
        if (elapsed >= 120 && rec.state==="recording") rec.stop();
      },500);
      setStarted(true);
    } catch { cancel(); setError("Video recording isn't available here. Choose a clip from your device."); }
  }
  async function remove(ref:string) {
    if (!ref.startsWith(prefix(scope))) return;
    setBusy(true);
    try { await deleteCapture(ref); latest.current.onChange(latest.current.value.filter(r=>r!==ref)); setConfirm(""); }
    catch { setError("Couldn't remove it. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="jk-capture" role="group" aria-label={label}>
    {privacy.notice}
    {scope!=="sample" && <small>Saved in this browser only. No automatic sharing. Keep others out of frame.</small>}
    {value.length>0 && <div className="jk-captures">{value.map(ref=><figure key={ref}>
      <MediaPreview mediaRef={ref}/>
      {confirm===ref ? <div className="jk-caps"><button type="button" disabled={busy} onClick={()=>void remove(ref)}>Delete from device</button><button type="button" onClick={()=>setConfirm("")}>Keep</button></div> :
        <button type="button" disabled={busy || !!camera} onClick={()=>setConfirm(ref)}>Remove</button>}
    </figure>)}</div>}
    {camera ? <div className="jk-lens">
      <video autoPlay playsInline muted ref={player} aria-label="Camera preview"/>
      <p>{camera==="photo" ? "Frame your photo." : started ? "Recording with sound · "+seconds+" / 120 s" : "Video includes sound · up to 2 minutes"}</p>
      <div className="jk-caps">
        <button type="button" onClick={camera==="photo" ? still : started ? ()=>{if(recorder.current?.state==="recording")recorder.current.stop();} : record}>{camera==="photo"?"Save photo":started?"Stop & save":"Start recording"}</button>
        <button type="button" onClick={cancel}>{started ? "Discard clip" : "Cancel"}</button>
      </div>
    </div> : <div className="jk-caps">
      <button type="button" disabled={busy} onClick={()=>privacy.request(()=>void open("photo"))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/></svg>Photo</button>
      {accept==="both" && <button type="button" disabled={busy} onClick={()=>privacy.request(()=>void open("video"))}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 7-4v12l-7-4Z"/></svg>Record</button>}
      <button type="button" disabled={busy} onClick={()=>privacy.request(()=>upload.current?.click())}>Upload</button>
    </div>}
    <input aria-label={label+" from device"} hidden type="file" accept={accept==="both"?"image/*,video/*":"image/*"} ref={upload} onChange={pick}/>
    {scope==="sample" && !camera && <details className="jk-try"><summary>Try sample media</summary>
      <div className="jk-caps"><button type="button" disabled={busy} onClick={()=>void example(false)}>Use sample photo</button>
      {accept==="both" && <button type="button" disabled={busy} onClick={()=>void example(true)}>Use sample squat clip</button>}</div>
    </details>}
    <input aria-label="Device camera" hidden type="file" capture="environment" accept="image/*" ref={native} onChange={pick}/>
    {accept==="both" && <input aria-label="Device video camera" hidden type="file" capture="environment" accept="video/*" ref={nativeVideo} onChange={pick}/>}
    {busy && <span role="status">One moment…</span>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
