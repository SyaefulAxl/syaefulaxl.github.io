---
layout: default
title: Blog — Syaeful Aziz Zulkifli
description: Notes on AI automation, business platforms, Linux servers and building products solo.
---
# Blog

Notes on AI automation, business platforms, Linux servers and building products solo.

<ul class="post-list">
{% for post in site.posts %}
<li><a href="{{ post.url }}"><strong>{{ post.title }}</strong></a><br>
<span class="meta">{{ post.date | date: "%d %B %Y" }}</span><br>{{ post.excerpt }}</li>
{% endfor %}
</ul>
