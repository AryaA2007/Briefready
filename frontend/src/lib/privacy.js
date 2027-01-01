const EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_LIKE = /\+?\d[\d\s().-]{8,}\d/g

// Hide emails and phone numbers before the text leaves the browser.
// Only 10-15 digit numbers count as phones, so prices and dates stay readable.
export function redactPII(text) {
  return text.replace(EMAIL, '[email hidden]').replace(PHONE_LIKE, (match) => {
    const digits = match.replace(/\D/g, '').length
    return digits >= 10 && digits <= 15 ? '[phone hidden]' : match
  })
}
