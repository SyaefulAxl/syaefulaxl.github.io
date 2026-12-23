---
layout: post
title: "From a German PDF to an Interactive Catalog of 790 Items"
description: How I turned a German equipment PDF into the searchable Kelheim catalog, with 790 items in 11 categories. Try a small example of the filters.
cover: post2
cover_alt: A printed valve illustration becomes a digital technical drawing.
date: 2026-12-14
tags: [automation, data, web]
---
The Kelheim catalog started as a German PDF with photos and specifications for **790 pieces of industrial equipment**. Imagine looking for a particular pump when you know the motor power but have no idea which page it’s on.

I turned that document into a searchable English catalog. Buyers can filter the listings across **11 categories**, then open a card to see the building, zoom in on photos, compare specifications and follow the document links.

## From a line of text to a record

Here’s a fictional example of the conversion. A line in German might read <span lang="de">“Kreiselpumpe · Gebäude B · Leistung 7,5 kW”</span>. The item becomes a **centrifugal pump**, the location becomes **Building B**, and the power field holds **7.5 kW**. Separating those fields makes the item easier to find.

The decimal comma matters. To check this example, compare the number and unit with the original line, then match the building and item to the photo and document. A listing that says 75 kW would describe a very different pump.

## Try the category filter

These three sample records illustrate the idea. All values are fictional.

<div class="example">
  <div id="sample-controls" hidden>
    <label for="sample-category">Equipment category
      <select id="sample-category" aria-controls="sample-list">
        <option value="all">All categories</option>
        <option value="pumps">Pumps</option>
        <option value="motors">Motors</option>
      </select>
    </label>
    <p role="status" id="sample-count"></p>
  </div>
  <ul id="sample-list">
    <li data-category="pumps"><strong>Centrifugal pump</strong> <span>Building B · 7.5 kW</span></li>
    <li data-category="motors"><strong>Induction motor</strong> <span>Building A · 11 kW</span></li>
    <li data-category="pumps"><strong>Feed pump</strong> <span>Building C · 4 kW</span></li>
  </ul>
</div>

The useful question at the start of a catalog project is simple: what will a buyer know when they arrive? The answer tells you which fields deserve a filter.

<p class="actions"><a class="btn primary" tabindex="0" href="mailto:{{ site.data.person.email }}?subject=Catalog%20project">Discuss a catalog project <span aria-hidden="true">↗</span></a></p>
