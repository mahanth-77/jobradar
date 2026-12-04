// A cache-bypassing request may still receive an explicitly aged intermediary response.
export function isCachedListingResponse(response: Response): boolean {
  const age = response.headers?.get('age')
  return (age != null && age !== '0') || /\b11[01]\s/.test(response.headers?.get('warning') ?? '')
}

export function hasUnconsumedListingPage(response: Response): boolean {
  return response.status === 206 || /\brel\s*=\s*"?next\b/i.test(response.headers?.get('link') ?? '')
}
