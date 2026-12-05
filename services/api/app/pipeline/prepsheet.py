"""Doctor Visit Prep Sheet, rendered as print-ready HTML.

The app turns this HTML into a PDF on the device (expo-print on iOS/Android,
the browser's "Save as PDF" on web). Rendering in a real browser engine gives
correct Urdu/Arabic shaping and right-to-left layout for free, which server-side
PDF libraries handle poorly.
"""
from __future__ import annotations

from datetime import date
from html import escape

from .compose import _fmt, _range_text
from .flags import FlaggedValue
from .i18n import t


def render(flagged: list[FlaggedValue], summary: dict, lang: str, *, lab_name: str | None,
           collected_on: date | None, person: str | None) -> str:
    rtl = lang == "ur"
    attention = [f for f in flagged if f.severity >= 1] or flagged[:5]
    trends = {tr["analyte_key"]: tr for tr in summary.get("trends", [])}

    rows = []
    for f in attention:
        status = t(lang, "status_" + f.status)
        tr = trends.get(f.analyte_key)
        trend = ""
        if tr:
            arrow = {"up": "↑", "down": "↓", "same": "→"}[tr["direction"]]
            trend = f'<div class="trend"><bdi dir="ltr">{arrow} {_fmt(tr["previous"], 2)} → {_fmt(tr["current"], 2)}</bdi></div>'
        rows.append(
            f'<tr class="sev{f.severity}"><td><b>{escape(f.name)}</b>{trend}</td>'
            f'<td class="num"><bdi dir="ltr">{_fmt(f.value, 2)} <span class="unit">{escape(f.unit)}</span></bdi></td>'
            f'<td class="num"><bdi dir="ltr">{escape(_range_text(f))}</bdi></td>'
            f'<td><span class="pill p{f.severity}">{escape(status)}</span></td></tr>')

    questions = "".join(f'<li><span class="box"></span>{escape(q["text"])}</li>' for q in summary.get("questions", []))
    bring = "".join(f'<li><span class="box"></span>{escape(x)}</li>' for x in t(lang, "prep_bring_items").split("|"))
    urgent = summary.get("urgent")
    urgent_html = (f'<div class="urgent"><b>⚠ {escape(urgent["title"])}</b><br>{escape(urgent["text"])}</div>'
                   if urgent else "")
    seen = set()
    sources = []
    for c in summary.get("citations", {}).values():
        if c["source_url"] in seen:
            continue
        seen.add(c["source_url"])
        sources.append(f'<li>{escape(c["source_name"])} — <span class="url">{escape(c["source_url"])}</span></li>')

    meta = " · ".join(x for x in [escape(person or ""), escape(lab_name or ""),
                                   collected_on.isoformat() if collected_on else ""] if x)

    return f"""<!doctype html>
<html lang="{lang}" dir="{'rtl' if rtl else 'ltr'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(t(lang, 'prep_title'))}</title>
<style>
  @page {{ size: A4; margin: 16mm 14mm; }}
  * {{ box-sizing: border-box; }}
  body {{ font-family: -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Nastaliq Urdu', 'Noto Naskh Arabic', Arial, sans-serif;
         color: #0f172a; margin: 0; padding: 24px; background: #fff; font-size: 13px; line-height: 1.5; }}
  .brand {{ display:flex; align-items:center; gap:10px; padding-bottom:14px; border-bottom: 3px solid #6366f1; margin-bottom: 18px; }}
  .logo {{ width:34px; height:34px; border-radius:10px; background: linear-gradient(135deg,#4f46e5,#7c3aed 55%,#06b6d4);
           color:#fff; font-weight:800; display:flex; align-items:center; justify-content:center; font-size:16px; }}
  h1 {{ font-size: 22px; margin: 0; letter-spacing: -0.3px; }}
  .meta {{ color:#64748b; font-size:12px; }}
  h2 {{ font-size: 14px; text-transform: uppercase; letter-spacing: .8px; color:#4f46e5; margin: 22px 0 8px; }}
  table {{ width:100%; border-collapse: collapse; }}
  th {{ text-align:start; font-size:11px; color:#64748b; font-weight:600; padding:6px 8px; border-bottom:1px solid #e2e8f0; }}
  td {{ padding:9px 8px; border-bottom:1px solid #f1f5f9; vertical-align: top; }}
  td.num {{ white-space: nowrap; font-variant-numeric: tabular-nums; }}
  .unit {{ color:#64748b; font-size:11px; }}
  .trend {{ color:#64748b; font-size:11px; margin-top:2px; }}
  .pill {{ display:inline-block; padding:2px 9px; border-radius:999px; font-size:11px; font-weight:600; }}
  .p0 {{ background:#dcfce7; color:#166534; }} .p1 {{ background:#fef3c7; color:#92400e; }}
  .p2 {{ background:#ffedd5; color:#9a3412; }} .p3 {{ background:#fee2e2; color:#991b1b; }}
  ul {{ list-style:none; padding:0; margin:0; }}
  li {{ display:flex; gap:10px; padding:6px 0; align-items:flex-start; }}
  .box {{ flex: 0 0 14px; height:14px; border:1.5px solid #94a3b8; border-radius:4px; margin-top:3px; }}
  .urgent {{ background:#fef2f2; border:1px solid #fecaca; color:#7f1d1d; border-radius:12px; padding:12px 14px; margin-bottom:12px; }}
  .notes div {{ border-bottom:1px solid #cbd5e1; height:28px; }}
  .sources li {{ display:block; font-size:11px; color:#475569; padding:2px 0; }}
  .url {{ color:#4f46e5; word-break: break-all; }}
  .foot {{ margin-top:22px; padding-top:10px; border-top:1px solid #e2e8f0; font-size:11px; color:#64748b; }}
  .cols {{ display:grid; grid-template-columns: 1fr 1fr; gap: 0 28px; }}
  @media (max-width: 640px) {{ .cols {{ grid-template-columns: 1fr; }} body {{ padding: 16px; }} }}
</style></head>
<body>
  <div class="brand"><div class="logo">N</div><div><h1>{escape(t(lang, 'prep_title'))}</h1>
  <div class="meta">{escape(t(lang, 'prep_for'))}{(' · ' + meta) if meta else ''}</div></div></div>
  {urgent_html}
  <h2>{escape(t(lang, 'prep_flagged'))}</h2>
  <table><thead><tr><th>{escape(t(lang, 'col_test'))}</th><th>{escape(t(lang, 'col_result'))}</th>
  <th>{escape(t(lang, 'col_range'))}</th><th>{escape(t(lang, 'col_status'))}</th></tr></thead>
  <tbody>{''.join(rows)}</tbody></table>
  <div class="cols">
    <div><h2>{escape(t(lang, 'prep_questions'))}</h2><ul>{questions}</ul></div>
    <div><h2>{escape(t(lang, 'prep_bring'))}</h2><ul>{bring}</ul>
      <h2>{escape(t(lang, 'prep_notes'))}</h2><div class="notes"><div></div><div></div><div></div><div></div></div></div>
  </div>
  <h2>{escape(t(lang, 'sources'))}</h2><ul class="sources">{''.join(sources)}</ul>
  <div class="foot">{escape(t(lang, 'disclaimer'))}<br>{escape(t(lang, 'generated', date=date.today().isoformat()))}</div>
</body></html>"""
