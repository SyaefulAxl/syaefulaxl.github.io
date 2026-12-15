---
layout: default
title: Blog — Syaeful Aziz Zulkifli
description: Notes on AI automation, business platforms, Linux servers and building products solo.
---
# Featured <span class="grad">Posts</span>

<p class="lead">Notes on AI automation, business platforms, Linux servers and building products solo.</p>

<ul class="post-list">
{% for post in site.posts %}
<li><div><span class="meta">{{ post.date | date: "%B %d, %Y" }}</span><br>
<a href="{{ post.url }}">{{ post.title }}</a>
<p>{{ post.excerpt | strip_html | truncate: 160 }}</p>
<span class="meta">◷ {{ post.content | number_of_words | divided_by: 180 | plus: 1 }} min read</span></div>
<div class="thumb" style="background-image:url(/assets/{% if forloop.index == 1 %}post2.webp{% else %}post1.webp{% endif %})"></div></li>
{% endfor %}
</ul>
