"use client";
import styles from "./watch.module.css";

export default function Download({ json }: { json: string }) {
  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "gapradar-competitor-watch-synthetic.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return <button type="button" className={styles.action} onClick={download}>Download synthetic report (JSON)</button>;
}
