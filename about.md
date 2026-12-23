---
layout: default
title: About — Syaeful Aziz Zulkifli
description: IT Manager based in Bandung with 15+ years in network support, operations, AI automation and business platforms. Available for remote work.
permalink: /about/
---
{% assign person = site.data.person %}
<header class="about-hero">
  <img class="about-photo" src="{{ '/foto-syaef.jpg' | relative_url }}" alt="Syaeful Aziz Zulkifli" width="400" height="400">
  <div>
    <p class="eyebrow">About me</p>
    <h1>Hi, I’m <span class="accent">Syaef.</span></h1>
    <p class="lead">I'm {{ person.name }}, an IT Manager in {{ person.location }}. I’ve spent more than 15 years working in IT, from supporting networks and servers to managing operations and building AI tools.</p>
    <p>I’m open to remote work on WhatsApp CRM, document automation and business platforms. I handle the complexity so your team can focus on the work.</p>
    <div class="actions">
      <a class="btn primary" tabindex="0" href="{{ person.chat }}">Chat on WhatsApp</a>
      <a class="btn" tabindex="0" href="mailto:{{ person.email }}">Email me</a>
    </div>
  </div>
</header>

<section class="section" id="experience" tabindex="-1" aria-labelledby="experience-title">
  <h2 id="experience-title">Career <span class="accent">timeline</span></h2>
  <p class="lead">My first projects included a Samba server at school and a captive portal for network access in college. Here are a few milestones since then.</p>
  <ol class="cards timeline">
    <li>
      <span class="eyebrow">2023</span>
      <h3>India onboarding</h3>
      <p>I went to India to learn how the business worked on the ground before leading IT there.</p>
    </li>
    <li>
      <span class="eyebrow">2024–2025</span>
      <h3>AI and automation</h3>
      <p>I worked with retrieval-augmented generation, AI agents, WhatsApp automation and knowledge services.</p>
    </li>
    <li>
      <span class="eyebrow">2026</span>
      <h3>ALICE in Thailand</h3>
      <p>On my first assignment in Thailand, I built <a href="{{ '/#alice' | relative_url }}" tabindex="0">ALICE</a> to help sales teams follow up on WhatsApp conversations.</p>
    </li>
  </ol>
</section>

<section class="section operations" id="operations" tabindex="-1" aria-labelledby="operations-title">
  <h2 id="operations-title">IT <span class="accent">operations</span></h2>
  <p>I manage infrastructure, security, vendors and budgets alongside software development. I’ve worked on site in Indonesia, India and Thailand, and supported teams remotely in Bangladesh, Egypt, the UAE (Dubai), China, Mexico, Brazil, Malaysia, Vietnam and Singapore.</p>
  <a class="text-link" href="{{ '/#services' | relative_url }}" tabindex="0">How I work <span aria-hidden="true">→</span></a>
</section>
