export function company(v) {
  const text = v.normalize('NFKC').trim().replace(/\s+/g, ' ')
  return (
    text
      .replace(
        /(?:[\s,]+(?:l\.?l\.?c|co|plc|ltd|limited|inc(?:orporated)?|corp(?:oration)?|gmbh|ag|s\.?a\.?s?|sarl|bv|srl|pty|pvt|llp|lp|kg|oy|ab|k\.?k)\.?)+$/i,
        '',
      )
      .replace(/^(株式会社|有限会社)|(?:株式会社|有限会社|股份有限公司|有限公司)$/gu, '')
      .trim() || text
  )
}
