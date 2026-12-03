// ---------------------------------------------------------------
// Ajustes de accesibilidad. "Destellos suaves" quita los fogonazos
// de pantalla y baja el brillo de rayos y columnas de luz, para
// quien es sensible a las luces intermitentes. Viene activado.
// ---------------------------------------------------------------
const KEY = 'td-softfx';

export const settings = {
  softFx: true,
  load() {
    try { const v = localStorage.getItem(KEY); if (v !== null) this.softFx = v === '1'; } catch (e) { /* sin almacenamiento */ }
    return this;
  },
  setSoft(v) {
    this.softFx = v;
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
  },
};
settings.load();
