---
layout: default
title: Album — Syaeful Aziz Zulkifli
description: Six concept illustrations about Syaeful’s work in automation, business software, IT operations and searchable catalogs.
permalink: /album/
cover: hero
cover_alt: Messages, workflow nodes and charts linked to a dashboard.
---
<header class="page-intro">
  <p class="eyebrow">Album</p>
  <h1 id="album">Work in <span class="accent">illustrations</span></h1>
  <p class="lead">These six concept illustrations tell the stories behind my projects and career. Choose one to explore the work.</p>
</header>

<div class="gallery">
  {% for entry in site.data.illustrations %}
    {% assign image_name = entry[0] %}
    {% assign illustration = entry[1] %}
    {% if illustration.url %}
      {% assign load = 'lazy' %}
      {% if forloop.first %}{% assign load = 'eager' %}{% endif %}
      <a href="{{ illustration.url | relative_url }}" tabindex="0">
        <figure>
          <div class="frame">
            {% include image.html name=image_name loading=load sizes="(max-width: 620px) 92vw, (max-width: 960px) 45vw, 358px" %}
          </div>
          <figcaption>
            <strong>{{ illustration.title }} <span aria-hidden="true">→</span></strong>
            {{ illustration.description }}
          </figcaption>
        </figure>
      </a>
    {% endif %}
  {% endfor %}
</div>
