#!/usr/bin/env python3
"""Writes the Pinterest feeds from the queue: every pin whose day has come.

    python3 .github/release_pins.py [yyyy-mm-dd]

pins-queue.json lists the pins and the day each one is released (UTC). Each
board has its own feed, pins/<feed>.xml, which Pinterest reads (Settings >
Bulk create Pins > Auto-publish) and turns into pins within a day. Run daily
by workflows/release-pins.yml; the pins' images are already in pins/.
The queue is filled by breathshape-site/tools/pins2_queue.py."""
import datetime
import email.utils
import html
import json
import os
import sys

BASE = 'https://breathshape.github.io'
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
KEEP = 60  # the newest pins in each feed; Pinterest has seen the older ones
FEEDS = {'Breathing exercises': 'exercises', 'Breathing printables': 'printables'}

today = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now(datetime.timezone.utc).date().isoformat()
queue = json.load(open(os.path.join(HERE, 'pins-queue.json')))['pins']
for board, feed in FEEDS.items():
    path = os.path.join(SITE, 'pins', f'{feed}.xml')
    old = open(path).read() if os.path.exists(path) else ''
    # A pin once in the feed stays, so a run on an earlier date takes nothing back.
    out = sorted((p for p in queue if p['board'] == board
                  and (p['day'] <= today or f'breathshape-pin-{p["id"]}<' in old)),
                 key=lambda p: (p['day'], p['id']), reverse=True)[:KEEP]
    items = []
    for p in out:
        img = f'{BASE}/pins/{p["id"]}.png'
        size = os.path.getsize(os.path.join(SITE, 'pins', f'{p["id"]}.png'))
        when = datetime.datetime.fromisoformat(p['day'] + 'T14:00:00+00:00')
        items.append(f'''<item>
<title>{html.escape(p["title"])}</title>
<link>{html.escape(p["link"])}</link>
<description>{html.escape(p["description"])}</description>
<guid isPermaLink="false">breathshape-pin-{p["id"]}</guid>
<pubDate>{email.utils.format_datetime(when)}</pubDate>
<enclosure url="{img}" type="image/png" length="{size}"/>
<media:content url="{img}" medium="image" type="image/png" width="1000" height="1500"/>
</item>''')
    built = items and email.utils.format_datetime(
        datetime.datetime.fromisoformat(out[0]['day'] + 'T14:00:00+00:00'))
    xml = f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>BreathShape: {board}</title>
<link>{BASE}/</link>
<description>Breathing exercises you follow around a shape, with free printables.</description>
<language>en-us</language>
<atom:link href="{BASE}/pins/{feed}.xml" rel="self" type="application/rss+xml"/>
{f"<lastBuildDate>{built}</lastBuildDate>" if built else ""}
{chr(10).join(items)}
</channel>
</rss>
'''
    if xml != old:
        open(path, 'w').write(xml)
    print(f'{feed}.xml: {len(items)} pins up to {today}')
