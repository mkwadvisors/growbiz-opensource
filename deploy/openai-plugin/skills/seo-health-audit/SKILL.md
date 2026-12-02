---
name: seo-health-audit
description: Run a 0-100 executive SEO and AI crawlability audit on a website using Growbiz10xSEO, including robots.txt, sitemap.xml, llms.txt, technical signals, and a 5-page mini-audit.
---

# Growbiz10xSEO Health Audit

Use this workflow when the user asks to audit a website's SEO health, technical setup, or AI readiness.

## Steps

1. Run `check_site_seo` on the target domain to retrieve the 0-100 SEO & AI-readiness scorecard, `robots.txt`, `sitemap.xml`, `/llms.txt`, AI bot access (`GPTBot`, `ClaudeBot`, `PerplexityBot`), page speed, on-page tags, JSON-LD schema, and organic traffic estimates.
2. If the user wants broader page coverage without using another deep data check, run `crawl_top_pages` (free live-site preview) to inspect up to 5 pages from their sitemap for 4xx/5xx errors, duplicate titles, missing H1/meta tags, thin content, and missing Schema.
3. Present the results cleanly using Markdown tables:
   - Overall score and grade (A-F)
   - Technical, on-page, and AI-crawlability scorecard table with severity labels (`Critical`, `High`, `Medium`, `Pass`)
   - Top prioritized fixes in order of business impact
4. If the user asks how to fix the issues, run `get_starter_fix_preview` (free) to give them ready-to-paste homepage `/llms.txt` and `Organization` JSON-LD snippets, clearly separate **Quick DIY Wins (Today)** from **Done-For-You Growth (Needs Execution)**, and offer `request_raas_review` if they want Growbiz10x to execute the full roadmap on a Result-as-a-Service (RAAS) basis.
