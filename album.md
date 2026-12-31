---
layout: default
title: Album — Syaeful Aziz Zulkifli
description: Explore screenshots of ALICE, Kelheim, STNG and TexIQ, plus illustrations from my catalog and career stories.
permalink: /album/
cover: alice
cover_alt: ALICE’s WhatsApp inbox with a sample sales conversation.
---
<header class="page-intro">
  <p class="eyebrow">Album</p>
  <h1 id="album">Work in <span class="accent">pictures</span></h1>
  <p class="lead">ALICE, Kelheim and STNG show demo data. TexIQ shows a snapshot of public market data. Select an image to enlarge it.</p>
</header>
<div class="gallery">
  {% assign album_sizes = '(max-width: 620px) 94vw, (max-width: 960px) 45vw, 392px' %}
  {% for project in site.data.projects %}
    {% assign load = 'lazy' %}
    {% if forloop.first %}{% assign load = 'eager' %}{% endif %}
    <figure>
      {% include preview.html name=project.id art=project sizes=album_sizes loading=load %}
      <figcaption>
        <a href="{{ '/' | relative_url }}#{{ project.id }}" tabindex="0">{{ project.name }} {% include icon.html name="next" %}</a>
        {{ project.field }} · {{ project.source }}
      </figcaption>
    </figure>
  {% endfor %}
  {% assign stories = 'post2,post3' | split: ',' %}
  {% for key in stories %}
    {% assign story = site.data.illustrations[key] %}
    <figure>
      {% include preview.html name=key art=story sizes=album_sizes %}
      <figcaption>
        <a href="{{ story.url | relative_url }}" tabindex="0">{{ story.title }} {% include icon.html name="next" %}</a>
        {{ story.description }}
      </figcaption>
    </figure>
  {% endfor %}
</div>
