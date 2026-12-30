---
layout: default
title: Album — Syaeful Aziz Zulkifli
description: Browse interface concepts for ALICE, Kelheim, STNG and TexIQ alongside illustrations from my catalog and career stories.
permalink: /album/
cover: hero
cover_alt: Messages, workflow nodes and charts linked to a dashboard.
---
<header class="page-intro">
  <p class="eyebrow">Album</p>
  <h1 id="album">Work in <span class="accent">illustrations</span></h1>
  <p class="lead">These interface concepts use sample data. Enlarge an image or follow its caption to the project or story.</p>
</header>
<div class="gallery">
  {% assign album_sizes = '(max-width: 620px) 94vw, (max-width: 960px) 45vw, (max-width: 1280px) 50vw, 640px' %}
  {% for project in site.data.projects %}
    {% assign load = 'lazy' %}
    {% if forloop.first %}{% assign load = 'eager' %}{% endif %}
    <figure>
      {% include preview.html name=project.id art=project sizes=album_sizes loading=load %}
      <figcaption>
        <a href="{{ '/' | relative_url }}#{{ project.id }}" tabindex="0">{{ project.name }} {% include icon.html name="next" %}</a>
        {{ project.field }}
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
