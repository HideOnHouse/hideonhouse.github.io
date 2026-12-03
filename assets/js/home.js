// Home page: hero pipeline, skills depth highlight, timeline band <-> period card linking.
import './site.js'
import './hero.js'

/* ---- Skills: highlight one depth level ---------------------------------- */
const sk = document.querySelector('[data-skills]')
document.querySelectorAll('input[name="skf"]').forEach((x) => x.addEventListener('change', () => {
  if (x.checked) sk.dataset.focus = x.value
}))

/* ---- Timeline: hovering a band lights its period card, and vice versa ------ */
const tlh = document.querySelector('[data-tlh]')
if (tlh) {
  const set = (p) => tlh.querySelectorAll('[data-p]').forEach((el) => el.classList.toggle('is-hot', !!p && el.dataset.p === p))
  tlh.querySelectorAll('[data-p]').forEach((el) => {
    el.addEventListener('pointerenter', () => set(el.dataset.p))
    el.addEventListener('pointerleave', () => set(null))
    el.addEventListener('focusin', () => set(el.dataset.p))
    el.addEventListener('focusout', () => set(null))
  })
}
