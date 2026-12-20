<template>
  <svg class="art" viewBox="0 0 420 268" aria-hidden="true">
    <defs>
      <linearGradient id="card" x2="1" y2="1">
        <stop stop-color="#50e6ac"/><stop offset=".36" stop-color="#109470"/>
        <stop offset=".74" stop-color="#064735"/><stop offset="1" stop-color="#092b28"/>
      </linearGradient>
      <linearGradient id="gold" x2=".7" y2="1">
        <stop stop-color="#ffeac2"/><stop offset=".35" stop-color="#d89c49"/>
        <stop offset=".6" stop-color="#fff1ba"/><stop offset="1" stop-color="#c88a37"/>
      </linearGradient>
      <linearGradient id="ivory" x2=".4" y2="1">
        <stop stop-color="#fff"/><stop offset="1" stop-color="#c9d8cd"/>
      </linearGradient>
      <clipPath id="edge"><rect width="286" height="174" rx="18"/></clipPath>
      <g id="coin">
        <path d="M0 0v9a35 12 0 0 0 70 0V0" fill="url(#gold)" stroke="#996320"/>
        <path v-for="i in 21" :key="i" :d="'M'+ (i*3.15) +' '+ (12*Math.sqrt(1-((i*3.15-35)/35)**2)) +'v8'" stroke="#81531d" opacity=".6"/>
        <ellipse cx="35" rx="35" ry="12" fill="url(#gold)" stroke="#ffdf92"/>
        <ellipse cx="35" rx="29" ry="9" stroke="#996720" fill="none"/>
      </g>
    </defs>
    <g transform="translate(49 63) rotate(-10)">
      <rect y="4" width="286" height="174" rx="18" fill="#06261e" stroke="#29886b"/>
      <rect width="286" height="174" rx="18" fill="url(#card)" stroke="#8ef0c8"/>
      <g clip-path="url(#edge)" fill="none" stroke="#a1ffd3" stroke-width=".75" opacity=".38">
        <ellipse v-for="i in 52" :key="i" cx="239" cy="112" rx="118" ry="64" :transform="'rotate('+ i*3.46 +' 255 110)'"/>
      </g>
      <path d="M25 42V23l11 12 11-12v19m-25-10h28" stroke="#fff9df" fill="none" stroke-width="4" stroke-linejoin="round"/>
      <text x="58" y="40" fill="#fff" font-size="19" font-weight="650">Касса</text>
      <path v-for="i in 4" :key="i" :d="'M'+(239+i*5)+' '+(34-i*3)+'q'+i*4+' '+i*3+' 0 '+i*6" fill="none" stroke="#fffce1" stroke-width="2" stroke-linecap="round"/>
      <rect x="24" y="77" width="40" height="29" rx="6" fill="url(#gold)"/>
      <path d="M24 86h12l4-9m-16 20h12v-11m0 11 4 9m9-29 4 9h11m-11 0v11h11m-11 0-4 9" fill="none" stroke="#806132"/>
      <g fill="#eafff3">
        <circle v-for="i in 16" :key="i" :cx="19+i*9+Math.floor((i-1)/4)*14" cy="143" r="2.6"/>
      </g>
    </g>
    <g transform="translate(272 132) rotate(10)" stroke-linejoin="round">
      <path d="M0 24 28 0H98L73 24Z" fill="#fff" stroke="white" stroke-width="7"/>
      <path d="M73 24 98 0V72L73 97Z" fill="#9badab" stroke="#9badab" stroke-width="7"/>
      <rect x="-4" y="20" width="81" height="81" rx="10" fill="url(#ivory)" stroke="#fff"/>
      <g fill="#123d34">
        <circle v-for="i in [16,57]" :key="i" :cx="i" :cy="i+24" r="7"/>
        <circle cx="16" cy="81" r="7"/><circle cx="57" cy="40" r="7"/><circle cx="36.5" cy="60.5" r="7"/>
        <ellipse cx="32" cy="10" rx="7" ry="3"/><ellipse cx="68" cy="10" rx="7" ry="3"/>
        <ellipse v-for="i in 3" :key="i" :cx="79+i*5" :cy="91-i*21" rx="3" ry="6"/>
      </g>
    </g>
    <use v-for="i in 4" :key="i" href="#coin" x="202" :y="244-i*10"/>
    <use href="#coin" x="155" y="236"/>
  </svg>
</template>
