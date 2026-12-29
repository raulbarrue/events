"use client";
import { useState } from "react";
import { Share } from "./Icons";

export function ShareButton({ title }: { title: string }) {
  const [msg, setMsg] = useState("Share");
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setMsg("Link copied");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      window.prompt("Copy this link", url);
    }
    setTimeout(() => setMsg("Share"), 2000);
  }
  return (
    <button type="button" className="btn" onClick={share}>
      <Share />
      <span aria-live="polite">{msg}</span>
    </button>
  );
}
