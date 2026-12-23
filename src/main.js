const root = document.documentElement
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? ms * 0.3 : ms))

let world = null

/* ---------- Sahne ---------- */
async function openScene() {
  try {
    // Kılıf baskısı ve etiketler için font önce gelmeli
    await document.fonts.load('600 20px "Familjen Grotesk Variable"', 'Ferhat Işığı')
    const { World } = await import('./world/index.js')
    world = new World($('#sayfa'), $('#sahne'), { reduced })
    world.setNight(root.dataset.isik === 'kapali')
    world.night = world.nightTarget
    world.layout()
    world.ready = true
    world.start()
    let timer
    new ResizeObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(() => world.layout(), 120)
    }).observe($('#sayfa'))
    addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => world.layout(), 120) })
    if (matchMedia('(pointer: fine)').matches) {
      addEventListener('pointermove', (e) => world.pointer(e.clientX, e.clientY), { passive: true })
      document.addEventListener('pointerleave', () => world.pointerOut())
    }
    if (import.meta.env.DEV) window.world = world
  } catch (err) {
    console.warn('3B sahne açılamadı, sayfa düz hâliyle devam ediyor.', err)
    root.classList.add('sahnesiz')
    $('.konu-anlat').textContent = 'Bir konu seçin, bir cümlede ne işe yaradığını yazayım.'
  }
}
openScene()

/* ---------- Üst şerit ve ışık ---------- */
const onScroll = () => root.classList.toggle('kaydi', scrollY > innerHeight * 0.5)
addEventListener('scroll', onScroll, { passive: true })
onScroll()

const lamp = $('.isik')
function paintLamp() {
  const off = root.dataset.isik === 'kapali'
  lamp.setAttribute('aria-pressed', String(off))
  $('.isik-yazi').textContent = off ? 'Işığı aç' : 'Işığı kapat'
  $('meta[name="theme-color"]').content = off ? '#0c1730' : '#c9d3d7'
}
paintLamp()
lamp.addEventListener('click', () => {
  const off = root.dataset.isik !== 'kapali'
  if (off) root.dataset.isik = 'kapali'
  else delete root.dataset.isik
  try { localStorage.setItem('isik', off ? 'kapali' : 'acik') } catch {}
  world?.setNight(off)
  paintLamp()
})
addEventListener('pointermove', (e) => {
  if (root.dataset.isik !== 'kapali') return
  const p = $('#sayfa')
  p.style.setProperty('--fx', `${e.clientX}px`)
  p.style.setProperty('--fy', `${e.clientY + scrollY}px`)
}, { passive: true })

/* ---------- 48 lab ---------- */
const TOPICS = {
  vlan: 'Tek switch, dört ayrı ağ. Renkler birbirini duymaz; konuşmak isteyen router’dan geçer.',
  stp: 'Döngü oluşunca yayın fırtınası ağı boğar. STP tek bir portu susturur (turuncu olan) ve fırtına diner.',
  etherchannel: 'Sekiz port tek hat gibi çalışır. Biri koparsa bağlantı düşmez, yalnızca daralır.',
  ospf: 'Router’lar haberi komşudan komşuya yayar. Herkes haritayı öğrenince trafik en kısa yoldan akar.',
  hsrp: 'Soldaki ağ geçidi düşer, sağda bekleyen yedek devralır. Kullanıcı fark etmez.',
  dhcp: 'IP dağıtma yetkisi yalnızca mavi portta. Başka bir porttan gelen sahte teklif kırmızıda kalır.',
  dai: 'Her ARP cevabı tek tek kontrol edilir. Kimliği tutmayan port dışarıda bırakılır.',
  gre: 'Uzaktaki iki uç, aradaki ağın içinden geçen bir tünelle yan yanaymış gibi konuşur.',
  wlan: 'Kablosuz istemciler de aynı ağın parçası. Sinyal erişim noktasından dalga dalga yayılır.',
}
const tell = $('.konu-anlat')
const idleText = tell.textContent
$$('[data-show]').forEach((b) => {
  b.setAttribute('aria-pressed', 'false')
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true'
    $$('[data-show]').forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)))
    tell.textContent = on ? TOPICS[b.dataset.show] : idleText
    if (world) { world.sw.show = on ? b.dataset.show : 'idle'; world.wake() }
  })
})

/* ---------- Fabrika ---------- */
const form = $('.paket')
const verdict = $('.paket-sonuc')
const NAMES = { ofis: 'Ofis', idmz: 'IDMZ', uretim: 'Üretim', yonetim: 'Yönetim' }
function pairTargets() {
  const from = form.elements.kaynak.value
  $$('input[name="hedef"]', form).forEach((i) => { i.disabled = i.value === from })
  if (form.elements.hedef.value === from || !form.elements.hedef.value) {
    const next = $$('input[name="hedef"]', form).find((i) => !i.disabled && i.value === (from === 'uretim' ? 'ofis' : 'uretim')) || $('input[name="hedef"]:not(:disabled)', form)
    next.checked = true
  }
}
pairTargets()
form.addEventListener('change', pairTargets)
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  const from = form.elements.kaynak.value, to = form.elements.hedef.value
  const { POLICY } = await import('./world/factory.js')
  const [ok, why] = POLICY[`${from}>${to}`]
  const show = () => {
    const b = document.createElement('b')
    b.textContent = ok ? 'Geçti. ' : 'ASA’da durdu. '
    verdict.replaceChildren(b, why)
  }
  verdict.textContent = `${NAMES[from]} ağından çıktı, core switch’e gidiyor.`
  if (world && !reduced) { world.factory.send(from, to, show); world.wake() } else show()
})

/* ---------- Yayın hattı ---------- */
const sw = (n) => $(`[data-salter="${n}"]`)
const STATES = {
  pc: ['açık, ama gerek yok', 'kapalı'],
  worker: ['çalışıyor', 'düştü'],
  api: ['cevap veriyor', 'hata dönüyor'],
}
const paintSwitches = () => Object.entries(STATES).forEach(([k, [on, off]]) => {
  $('small', sw(k).closest('label')).textContent = sw(k).checked ? on : off
})
paintSwitches()
const log = $('.kayit')
const runBtn = $('#calistir')
const stage = (id, state) => { const li = $(`[data-adim="${id}"]`); state ? (li.dataset.durum = state) : delete li.dataset.durum }
const say = (text, cls) => {
  const li = document.createElement('li')
  li.textContent = text
  if (cls) li.className = cls
  log.append(li)
}
$$('[data-salter]').forEach((i) => i.addEventListener('change', paintSwitches))
let running = false
runBtn.addEventListener('click', async () => {
  if (running) return
  running = true
  runBtn.setAttribute('aria-disabled', 'true')
  log.replaceChildren()
  ;['tetik', 'medya', 'istek', 'yayin'].forEach((s) => stage(s))
  const trigger = $('[data-adim="tetik"] span')
  trigger.textContent = 'Worker cron’u'

  stage('tetik', 'calisiyor')
  if (!sw('worker').checked) {
    say('Saat geldi, Worker’dan ses yok.', 'hata')
    stage('tetik', 'hata')
    await wait(1300)
    trigger.textContent = 'Actions, yedek'
    stage('tetik', 'calisiyor')
    say('Yedek tetik devrede: GitHub Actions kaçan yayını fark etti.')
    await wait(1000)
  } else {
    say('Saat geldi. Worker tetiği çekti.')
    await wait(800)
  }
  stage('tetik', 'tamam')
  stage('medya', 'calisiyor')
  await wait(700)
  say('Video R2’den alındı.')
  stage('medya', 'tamam')
  stage('istek', 'calisiyor')
  await wait(800)
  if (sw('api').checked) {
    stage('istek', 'tamam')
    stage('yayin', 'tamam')
    say(`Üç hesapta yayında.${sw('pc').checked ? '' : ' Bilgisayar hâlâ kapalı.'}`, 'tamam')
  } else {
    let recovered = false
    for (let k = 1; k <= 3 && !recovered; k++) {
      stage('istek', 'hata')
      say(`${k}. deneme: API hata döndü.`, 'hata')
      await wait(1100)
      stage('istek', 'calisiyor')
      await wait(350)
      recovered = sw('api').checked
    }
    if (recovered) {
      stage('istek', 'tamam')
      stage('yayin', 'tamam')
      say('API düzeldi, yayın çıktı.', 'tamam')
    } else {
      stage('istek', 'hata')
      say('Üç deneme de olmadı. Bana mail gitti, yayın telafi sırasına alındı.')
    }
  }
  runBtn.removeAttribute('aria-disabled')
  running = false
})

/* ---------- İletişim ---------- */
$('#kopyala').addEventListener('click', async (e) => {
  const b = e.currentTarget
  try {
    await navigator.clipboard.writeText('ferhatbaydir7@gmail.com')
    b.textContent = 'Kopyalandı'
  } catch {
    b.textContent = 'Kopyalanamadı, adrese tıkla'
  }
  setTimeout(() => (b.textContent = 'Adresi kopyala'), 2200)
})
