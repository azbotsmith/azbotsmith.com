# PWA demo config

One JSON file builds one self-contained demo.

```bash
python3 tools/build_pwa_demo.py demos/_configs/sunburst.json
python3 tools/build_pwa_demo.py demos/_configs/champion-air.json --out demos/_generated/champion-air
```

| Field | Meaning |
| --- | --- |
| slug | Folder name under demos/. Lowercase letters, numbers, hyphens. |
| business_name | Name shown in the title, copy, and manifest. |
| city | City shown in the header and sample homeowner label. |
| state | Optional. Defaults to AZ. |
| phone | Display phone. The call button uses the matching tel: link. |
| email | Optional office email. Shown only when show_email is true. |
| booking_url | Optional https booking link. Empty keeps the sample request form only. |
| primary_color | Main brand color, 6-digit hex. |
| accent_color | Accent brand color, 6-digit hex. |
| background_color | Optional page background. Defaults to #fbf6ee. |
| logo | "sunburst-svg" for the built-in sun mark, or a path to a PNG/JPG logo. |
| services | List of service names on the request form. |
| hours | List of {day, hours}. Empty hides the hours card. |
| indexable | true writes robots index,follow. false writes noindex,nofollow. Crawling rules stay in the site-root robots.txt; the generator does not write a robots.txt into the demo folder. |
| short_name | Optional home-screen label. |
| short_brand | Optional short name used in sample sentences. |

A new prospect demo is: copy sunburst.json, change the fields, run the generator, open the output folder.
