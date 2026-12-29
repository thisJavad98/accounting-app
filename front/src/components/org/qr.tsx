"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Generates a high-resolution PNG data URL for QR codes rendered in the browser. */
export function useQrDataUrl(value: string | null, width = 720) {
  const [dataUrl, setDataUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!value) {
      setDataUrl("");
      return;
    }
    setFailed(false);
    void QRCode.toDataURL(value, {
      width,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#201c19ff", light: "#ffffffff" },
    })
      .then((url) => {
        if (alive) setDataUrl(url);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [value, width]);

  return { dataUrl, failed };
}
