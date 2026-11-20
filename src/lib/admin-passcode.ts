function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function matchesAdminPasscode(passcode: string, configuredPasscodes: string | undefined): boolean {
  const codes = (configuredPasscodes ?? "").split(",").map((code) => code.trim()).filter(Boolean);
  return codes.some((code) => safeEqual(code, passcode.trim()));
}
