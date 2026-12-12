import { redirect } from "next/navigation";

/** API keys now live in Settings, under "For developers". */
export default function ApiKeysPage() {
  redirect("/settings#developers");
}
