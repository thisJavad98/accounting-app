import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { DongJoinView } from "@/components/dong-join-view";
import { SITE_URL } from "@/lib/site";

const BACKEND = (process.env.DAKHL_BACKEND_URL ?? "http://127.0.0.1:4000").replace(/\/$/, "");

type InvitePreview = {
  name: string;
  image_path: string | null;
  owner_nickname: string;
};

async function loadInvite(token: string): Promise<InvitePreview | null> {
  try {
    const response = await fetch(`${BACKEND}/invites/${encodeURIComponent(token)}`, { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { invite?: InvitePreview };
    return data.invite ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const invite = await loadInvite(token);
  const title = invite ? `${invite.name} · دَنگی دُنگی` : "دعوت دَنگی دُنگی";
  const description = invite
    ? `این لینک دعوت دَنگی دُنگی است. ${invite.owner_nickname} شما را به گروه «${invite.name}» دعوت کرده.`
    : "این لینک دعوت دَنگی دُنگی است. با آن می‌توانید به گروه بپیوندید.";
  const image = invite?.image_path
    ? `${SITE_URL}/api/backend/files/invites/${encodeURIComponent(token)}`
    : `${SITE_URL}/brand/icon-512.png`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/app/dong/join/${encodeURIComponent(token)}`,
      siteName: "دخل | Dakhl",
      locale: "fa_IR",
      type: "website",
      images: [{ url: image, alt: invite?.name ?? "دخل" }],
    },
    twitter: {
      card: invite?.image_path ? "summary_large_image" : "summary",
      title,
      description,
      images: [image],
    },
  };
}

async function InviteMetadataMarker() {
  await connection();
  return null;
}

export default function DongJoinPage() {
  return (
    <>
      <Suspense>
        <DongJoinView />
      </Suspense>
      <Suspense fallback={null}>
        <InviteMetadataMarker />
      </Suspense>
    </>
  );
}
