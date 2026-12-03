import { useState } from "react";

import { API_BASE } from "@/lib/vozzera/api";
import { avatarColorClass, initials } from "@/lib/vozzera/avatar";

type Props = { username: string; avatarURL?: string | undefined; className: string };

export function ProfileAvatar({ username, avatarURL, className }: Readonly<Props>) {
  const [failedURL, setFailedURL] = useState("");
  if (avatarURL && avatarURL !== failedURL) {
    return (
      <img
        src={`${API_BASE}${avatarURL}`}
        alt=""
        className={`${className} object-cover`}
        onError={() => setFailedURL(avatarURL)}
      />
    );
  }
  return (
    <span
      className={`${className} flex items-center justify-center font-bold ${avatarColorClass(username)}`}
    >
      {initials(username)}
    </span>
  );
}
