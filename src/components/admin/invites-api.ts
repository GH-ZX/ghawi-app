/* What the admin's invitation and account lists share: one way to save, one table of what went wrong. */

const ERRORS: Record<string, string> = {
  bad_id: "العنوان: أحرف لاتينية صغيرة وأرقام وشرطة فقط، مثل lina-omar.",
  need_label: "اكتب اسماً للدعوة.",
  taken: "هذا العنوان مستخدم لدعوة أخرى.",
  bad_username: "اسم المستخدم: ٣ أحرف لاتينية صغيرة أو أكثر، ويصح فيه الأرقام والشرطة، مثل lina.",
  username_taken: "اسم المستخدم هذا موجود، اختر غيره.",
  invite_taken: "هذه الدعوة لحساب آخر، أو عنوانها مستخدم. اختر دعوة أخرى.",
  need_name: "اكتب اسم صاحب الحساب.",
  short_password: "كلمة السر قصيرة، أقلها ٨ أحرف.",
  weak_password: "كلمة السر هذه سهلة التخمين. اختر غيرها أو اضغط «اقتراح».",
  no_account: "هذا الحساب لم يعد موجوداً، حدّث الصفحة.",
};

export const errorText = (failure: unknown) => ERRORS[(failure as Error).message] ?? "لم يتم الحفظ، حاول مرة أخرى.";

export async function sendJson(url: string, method: string, body?: object): Promise<void> {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (response.ok) return;
  const answer = (await response.json().catch(() => ({}))) as { error?: string };
  throw new Error(answer.error ?? "failed");
}
