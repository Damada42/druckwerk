import {
  findPrinterDevices,
  maskUrl,
  parsePrinterLive,
  printerFromDevice,
  type FilamentBooking,
  type FilamentSpool,
  type HaEntity,
  type HaStatus,
  type PrinterLiveResponse,
} from '@3dapp/shared';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { normalizeUrl } from '../src/ha/client.js';
import { FAKE_TOKEN, FakeHa, type RawEntity } from './fake-ha.js';

/** Echte Daten des P1S von Markus (Druckerleerlauf, 4 Spulen im AMS), Tokens ersetzt */
const FIXTURE = JSON.parse(
  readFileSync(new URL('./fixtures/bambu-p1s.json', import.meta.url), 'utf8'),
) as RawEntity[];
const DEVICE = '671ed8fd7336dc7aba6d6faa4470f6e6';
const SLOT = (n: number) => `sensor.p1s_01p09a431900844_ams_1_slot_${n}`;

const toEntities = (raw: RawEntity[]): HaEntity[] =>
  raw.map((r) => ({
    entityId: r.e,
    state: r.s,
    attributes: r.a,
    deviceId: r.d,
    viaDeviceId: r.v,
    deviceName: r.n,
    model: r.m,
  }));

describe('Live-Status aus Home-Assistant-Daten', () => {
  it('liest den P1S im Leerlauf mit deutschen Entity-Namen', () => {
    const live = parsePrinterLive(toEntities(FIXTURE), DEVICE);
    expect(live).toMatchObject({
      online: true,
      state: 'idle',
      stateLabel: 'Bereit',
      nozzleTemp: 29,
      nozzleTarget: 0, // nicht die Düsen-Temperatur verwechseln
      bedTemp: 25,
      taskName: null,
      startTime: null,
      weightG: 31.56,
      light: false,
      canPause: false,
      canStop: false,
      coverVersion: '2026-10-26T00:49:29.536174',
    });
    // Leere externe Spule wird ausgeblendet
    expect(live.ams).toEqual([
      expect.objectContaining({
        label: 'A1',
        type: 'PETG',
        color: '#ff671f',
        remain: 99,
        entityId: SLOT(1),
      }),
      expect.objectContaining({ label: 'A2', type: 'PLA', color: '#ffffff', remain: 100 }),
      expect.objectContaining({
        label: 'A3',
        name: 'Bambu PLA Basic',
        color: '#0a2989',
        remain: 61,
      }),
      expect.objectContaining({ label: 'A4', color: '#e4bd68', remain: 88, active: false }),
    ]);
  });

  it('findet nur den Drucker, nicht AMS oder externe Spule', () => {
    expect(findPrinterDevices(toEntities(FIXTURE))).toEqual([
      { id: DEVICE, name: 'the_one', model: 'P1S', kind: 'bambu' },
    ]);
  });

  it('schlägt Name und Modell mit Hersteller für einen neuen Drucker vor', () => {
    const withMaker = toEntities(FIXTURE).map((e) => ({ ...e, manufacturer: 'Bambu Lab' }));
    const [device] = findPrinterDevices(withMaker);
    expect(device.manufacturer).toBe('Bambu Lab');
    expect(printerFromDevice(device)).toEqual({ name: 'the_one', model: 'Bambu Lab P1S' });
    // Steht der Hersteller schon im Modell, nicht doppelt
    expect(
      printerFromDevice({ id: 'x', name: 'A20', model: 'Geeetech A20', manufacturer: 'Geeetech' }),
    ).toEqual({ name: 'A20', model: 'Geeetech A20' });
    expect(printerFromDevice({ id: 'x', name: 'X1', model: 'Klipper' })).toEqual({
      name: 'X1',
      model: 'Klipper',
    });
  });

  it('versteht englische Entity-Namen und zeigt Offline an', () => {
    const english = FIXTURE.map((r) => ({
      ...r,
      e: r.e
        .replace('the_one_druckstatus', 'the_one_print_status')
        .replace('the_one_temperatur_der_duse', 'the_one_nozzle_temperature')
        .replace('the_one_online', 'the_one_online'),
    }));
    expect(parsePrinterLive(toEntities(english), DEVICE)).toMatchObject({
      state: 'idle',
      nozzleTemp: 29,
    });
    // Bambu P3C: "Zieltemperatur vom Druckbett" statt "des Druckbett"
    const p3c = FIXTURE.map((r) => ({
      ...r,
      e: r.e.replace('zieltemperatur_des_druckbett', 'zieltemperatur_vom_druckbett'),
    }));
    const expected = parsePrinterLive(toEntities(FIXTURE), DEVICE).bedTarget;
    expect(parsePrinterLive(toEntities(p3c), DEVICE).bedTarget).toBe(expected);
    const offline = english.map((r) =>
      r.e === 'binary_sensor.the_one_online' ? { ...r, s: 'off' } : r,
    );
    expect(parsePrinterLive(toEntities(offline), DEVICE)).toMatchObject({
      state: 'offline',
      stateLabel: 'Offline',
    });
  });

  it('meldet laufenden Druck mit aktivem Slot und verfügbaren Knöpfen', () => {
    const ha = new FakeHa(FIXTURE);
    ha.print('running', { slot: 2, progress: 42, task: 'Halterung' });
    const live = parsePrinterLive(toEntities(ha.entities), DEVICE);
    expect(live).toMatchObject({
      state: 'running',
      progress: 42,
      taskName: 'Halterung',
      canPause: true,
      canStop: true,
      canResume: false,
    });
    expect(live.ams.find((s) => s.active)?.label).toBe('A2');
  });

  it('macht Adressen für die Anzeige teilweise unkenntlich', () => {
    expect(maskUrl('https://abcdefghijklmnopqrstuvwxyz012345.ui.nabu.casa')).toBe(
      'https://abc•••.ui.nabu.casa',
    );
    expect(maskUrl('http://192.168.1.50:8123')).toBe('http://192.168.•.•:8123');
    expect(maskUrl('http://homeassistant.local:8123')).toBe('http://hom•••.local:8123');
    expect(maskUrl('kaputt')).toBe('•••');
  });

  it('ergänzt bei der Adresse http:// und entfernt Pfade', () => {
    expect(normalizeUrl('homeassistant.local:8123/')).toBe('http://homeassistant.local:8123');
    expect(normalizeUrl(' https://ha.example.test/lovelace/0 ')).toBe('https://ha.example.test');
  });
});

describe('Home-Assistant-Anbindung über die API', () => {
  let ha: FakeHa;
  let built: Awaited<ReturnType<typeof buildApp>>;
  let uploadDir: string;
  const app = () => built.app;

  beforeEach(async () => {
    ha = new FakeHa(FIXTURE);
    uploadDir = mkdtempSync(path.join(tmpdir(), '3dapp-ha-'));
    built = await buildApp({ dbFile: ':memory:', uploadDir, haFetch: ha.fetch });
  });

  afterEach(async () => {
    await app().close();
    rmSync(uploadDir, { recursive: true, force: true });
  });

  const json = async <T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) => {
    const res = await app().inject({ method, url, payload });
    return { status: res.statusCode, body: (res.body ? res.json() : undefined) as T };
  };

  async function connect() {
    const res = await json('POST', '/api/ha/connections', {
      name: 'Zuhause',
      url: 'ha.test:8123',
      token: FAKE_TOKEN,
    });
    expect(res.status).toBe(201);
  }

  async function linkPrinter() {
    await json('PUT', '/api/printers/1', { haDeviceId: DEVICE });
  }

  async function spool(name: string, slot: number) {
    const s = await json<FilamentSpool>('POST', '/api/spools', {
      typeId: 1,
      manufacturer: 'Bambu Lab',
      colorName: name,
      weightTotalG: 1000,
    });
    await json('POST', '/api/ams-link', { entityId: SLOT(slot), spoolId: s.body.id });
    return s.body.id;
  }

  const remaining = async (id: number) =>
    (await json<FilamentSpool>('GET', `/api/spools/${id}`)).body.weightRemainingG;

  it('speichert Verbindung nur mit gültigem Token; Adresse und Token verlassen den Server nie', async () => {
    const bad = await json<{ error: string }>('POST', '/api/ha/connections', {
      name: 'Zuhause',
      url: 'ha.test:8123',
      token: 'falsch',
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe(
      'Home Assistant „Zuhause“ lehnt den Token ab – bitte einen neuen erstellen.',
    );
    expect((await json<HaStatus>('GET', '/api/ha/status')).body).toEqual({ connections: [] });

    await connect();
    const status = await json<HaStatus>('GET', '/api/ha/status');
    expect(status.body).toEqual({
      connections: [
        {
          id: 1,
          name: 'Zuhause',
          url: 'http://ha•••.test:8123',
          local: false,
          ok: true,
          version: '2026.10.4',
          printers: [
            { id: DEVICE, name: 'the_one', model: 'P1S', location: 'Zuhause', kind: 'bambu' },
          ],
        },
      ],
    });
    expect(JSON.stringify(status.body)).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(status.body)).not.toContain('ha.test');

    // Nur umbenennen: Adresse und Token bleiben
    expect((await json('PUT', '/api/ha/connections/1', { name: 'Werkstatt' })).status).toBe(204);
    // Neuer Token muss wieder geprüft werden
    expect((await json('PUT', '/api/ha/connections/1', { token: 'falsch' })).status).toBe(400);
    const renamed = (await json<HaStatus>('GET', '/api/ha/status')).body.connections[0];
    expect(renamed).toMatchObject({ name: 'Werkstatt', ok: true });

    expect((await json('DELETE', '/api/ha/connections/1')).status).toBe(204);
    expect((await json('DELETE', '/api/ha/connections/1')).status).toBe(404);
    expect((await json<HaStatus>('GET', '/api/ha/status')).body.connections).toEqual([]);
  });

  it('zwei Standorte: jeder Drucker findet seinen, ein ausgefallener stört den anderen nicht', async () => {
    // Zweiter Standort mit eigenem P1S: gleiche Daten, andere Geräte-IDs und Entity-Namen
    const ids: Record<string, string> = {
      [DEVICE]: 'aaaa0000aaaa0000aaaa0000aaaa0000',
      e0f46f132bda8171bb9eb5c438684ab0: 'bbbb0000bbbb0000bbbb0000bbbb0000',
      b9f4374c311cd408b1ed90eb9a9334ad: 'cccc0000cccc0000cccc0000cccc0000',
    };
    let json2 = JSON.stringify(FIXTURE)
      .replaceAll('the_one', 'werkstatt')
      .replaceAll('p1s_01p09a431900844', 'p1s_werkstatt');
    for (const [from, to] of Object.entries(ids)) json2 = json2.replaceAll(from, to);
    const werkstatt = new FakeHa(
      JSON.parse(json2) as RawEntity[],
      'werkstatt',
      'p1s_werkstatt_ams_1',
    );
    let werkstattDown = false;
    const router: typeof fetch = (input, init) => {
      if (!String(input).includes('werkstatt.test')) return ha.fetch(input, init);
      if (werkstattDown) return Promise.reject(new TypeError('fetch failed'));
      return werkstatt.fetch(input, init);
    };
    await app().close();
    built = await buildApp({ dbFile: ':memory:', uploadDir, haFetch: router });

    await connect();
    const added = await json('POST', '/api/ha/connections', {
      name: 'Werkstatt',
      url: 'https://werkstatt.test',
      token: FAKE_TOKEN,
    });
    expect(added.status).toBe(201);
    const status = (await json<HaStatus>('GET', '/api/ha/status')).body;
    expect(status.connections.map((c) => [c.name, c.url, c.printers[0]?.name])).toEqual([
      ['Zuhause', 'http://ha•••.test:8123', 'the_one'],
      ['Werkstatt', 'https://wer•••.test', 'werkstatt'],
    ]);

    await linkPrinter();
    const second = await json('POST', '/api/printers', {
      name: 'P1S Werkstatt',
      model: 'Bambu Lab P1S',
      haDeviceId: 'aaaa0000aaaa0000aaaa0000aaaa0000',
    });
    expect(second.status).toBe(201);
    werkstatt.print('running', { slot: 1 });
    await built.ha.entities({ fresh: true });
    const live = async (id: number) =>
      (await json<PrinterLiveResponse>('GET', `/api/printers/${id}/live`)).body;
    expect(await live(1)).toMatchObject({ status: 'ok', live: { state: 'idle' } });
    expect(await live(2)).toMatchObject({ status: 'ok', live: { state: 'running' } });

    // Befehl geht an das richtige Home Assistant
    expect((await json('POST', '/api/printers/2/control', { action: 'pause' })).status).toBe(204);
    expect(werkstatt.calls.at(-1)?.entityId).toBe('button.werkstatt_druckvorgang_anhalten');
    expect(ha.calls).toEqual([]);

    // Werkstatt fällt aus: Zuhause läuft weiter, Werkstatt-Drucker zeigt den Grund
    werkstattDown = true;
    await built.ha.entities({ fresh: true });
    expect(await live(1)).toMatchObject({ status: 'ok' });
    expect(await live(2)).toEqual({
      status: 'error',
      error: 'Home Assistant „Werkstatt“ ist nicht erreichbar.',
    });
    const down = (await json<HaStatus>('GET', '/api/ha/status')).body.connections;
    expect(down.map((c) => c.ok)).toEqual([true, false]);
  });

  it('Live-Status: erst nicht eingerichtet, dann nicht verknüpft, dann Daten', async () => {
    const live = () => json<PrinterLiveResponse>('GET', '/api/printers/1/live');
    expect((await live()).body).toEqual({ status: 'unconfigured' });
    await connect();
    expect((await live()).body).toEqual({ status: 'unlinked' });
    await linkPrinter();
    const res = (await live()).body;
    expect(res.status).toBe('ok');
    if (res.status === 'ok') expect(res.live.ams).toHaveLength(4);

    await json('PUT', '/api/printers/1', { haDeviceId: 'gibts-nicht' });
    expect((await live()).body).toMatchObject({
      status: 'error',
      error: expect.stringMatching(/neu wählen/),
    });
  });

  it('steuert Pause und Licht über die passenden Entities, Vorschaubild kommt über den Server', async () => {
    await connect();
    await linkPrinter();
    ha.print('running', { slot: 1 });
    expect((await json('POST', '/api/printers/1/control', { action: 'pause' })).status).toBe(204);
    expect((await json('POST', '/api/printers/1/control', { action: 'light_on' })).status).toBe(
      204,
    );
    expect((await json('POST', '/api/printers/1/control', { action: 'formatieren' })).status).toBe(
      400,
    );
    expect(
      ha.calls.map(({ domain, service, entityId }) => ({ domain, service, entityId })),
    ).toEqual([
      { domain: 'button', service: 'press', entityId: 'button.the_one_druckvorgang_anhalten' },
      { domain: 'light', service: 'turn_on', entityId: 'light.the_one_druckraumbeleuchtung' },
    ]);

    const cover = await app().inject('/api/printers/1/cover');
    expect(cover.statusCode).toBe(200);
    expect(cover.headers['content-type']).toBe('image/png');
  });

  it('ordnet eine Spule einem Slot zu und löst die vorherige', async () => {
    const a = await spool('Weiß', 2);
    const b = await spool('Weiß neu', 2);
    const spools = (await json<FilamentSpool[]>('GET', '/api/spools')).body;
    expect(spools.find((s) => s.id === a)?.haTrayEntity).toBeNull();
    expect(spools.find((s) => s.id === b)?.haTrayEntity).toBe(SLOT(2));
  });

  it('meldet, in welchem Drucker und Slot eine Spule steckt', async () => {
    expect((await json('GET', '/api/ams-slots')).body).toEqual({});
    await connect();
    await linkPrinter();
    const printer = (await json<{ name: string }>('GET', '/api/printers/1')).body;
    const places = (await json<Record<string, unknown>>('GET', '/api/ams-slots')).body;
    expect(places[SLOT(3)]).toEqual({ printerId: 1, printerName: printer.name, slotLabel: 'A3' });
    expect(Object.keys(places)).toHaveLength(4);
  });

  it('übernimmt den Slot nicht beim Kopieren oder Bearbeiten einer Spule', async () => {
    const a = await spool('Schwarz', 1);
    const original = (await json<FilamentSpool>('GET', `/api/spools/${a}`)).body;
    const { id: _id, createdAt: _c, ...rest } = original;
    const copy = await json<FilamentSpool>('POST', '/api/spools', rest);
    expect(copy.status).toBe(201);
    expect(copy.body.haTrayEntity).toBeNull();

    // Bearbeiten schickt den Slot unverändert mit – er bleibt, ein anderer wird ignoriert
    const edited = await json<FilamentSpool>('PUT', `/api/spools/${a}`, {
      ...rest,
      colorName: 'Tiefschwarz',
      haTrayEntity: SLOT(4),
    });
    expect(edited.body).toMatchObject({ colorName: 'Tiefschwarz', haTrayEntity: SLOT(1) });
  });

  it('bucht nach fertigem Druck automatisch ab – aufgeteilt nach Druckzeit je Slot', async () => {
    await connect();
    await linkPrinter();
    const white = await spool('Weiß', 2);
    const blue = await spool('Blau', 3);
    const tick = (sec: number) =>
      built.watcher.tick(Date.parse('2026-10-26T10:00:00Z') + sec * 1000);
    const start = '2026-10-26T10:00:00+02:00';

    ha.print('prepare', { task: 'Halterung', start, weight: 30 });
    await tick(0);
    ha.print('running', { slot: 2, progress: 10 });
    await tick(20);
    await tick(40);
    await tick(60);
    ha.print('running', { slot: 3, progress: 80 });
    await tick(80);
    ha.print('finish', { slot: null, progress: 100 });
    await tick(100);

    // Weiß druckt von 20 bis 80 s, Blau von 80 bis 100 s (Vorbereitung zählt nicht) → 3:1 von 30 g
    expect(await remaining(white)).toBe(977.5);
    expect(await remaining(blue)).toBe(992.5);
    const bookings = (await json<FilamentBooking[]>('GET', '/api/bookings?printerId=1')).body;
    expect(bookings).toHaveLength(2);
    expect(bookings[0]).toMatchObject({ jobName: 'Halterung', estimated: true });

    // Weitere Abfragen nach dem Ende buchen nichts doppelt
    await tick(120);
    expect(await remaining(white)).toBe(977.5);

    // Rückgängig: Gramm kommen zurück
    expect((await json('DELETE', `/api/bookings/${bookings[0].id}`)).status).toBe(204);
    expect((await remaining(white)) + (await remaining(blue))).toBeGreaterThan(1970);
  });

  it('abgebrochener Druck: anteilig nach Fortschritt; Slot ohne Spule wird übersprungen', async () => {
    await connect();
    await linkPrinter();
    const white = await spool('Weiß', 2);
    const tick = (sec: number) => built.watcher.tick(1_000_000 + sec * 1000);

    ha.print('running', { slot: 2, progress: 50, weight: 40, task: 'Vase', start: 's1' });
    await tick(0);
    await tick(30);
    ha.print('failed', { slot: null });
    await tick(60);
    expect(await remaining(white)).toBe(980);
    expect((await json<FilamentBooking[]>('GET', '/api/bookings')).body[0]).toMatchObject({
      grams: 20,
      estimated: true,
    });

    // Slot 4 hat keine Spule im Bestand: nichts passiert, kein Fehler
    ha.print('running', { slot: 4, progress: 5, weight: 10, start: 's2' });
    await tick(90);
    await tick(120);
    ha.print('finish', { slot: null });
    await tick(150);
    expect((await json<FilamentBooking[]>('GET', '/api/bookings')).body).toHaveLength(1);
  });

  it('Geschwindigkeit: nur während des Drucks, schaltet das Select in HA um', async () => {
    await connect();
    await linkPrinter();
    const live = async () =>
      (
        (await json<PrinterLiveResponse>('GET', '/api/printers/1/live')).body as {
          live: { speed: string | null; canSetSpeed: boolean };
        }
      ).live;

    // Leerlauf: HA meldet das Select als „unavailable“
    expect(await live()).toMatchObject({ speed: null, canSetSpeed: false });
    expect((await json('POST', '/api/printers/1/speed', { speed: 'sport' })).status).toBe(409);

    ha.print('running', { slot: 1 });
    await built.ha.entities({ fresh: true }); // Zwischenspeicher (2 s) nach Zustandswechsel leeren
    expect(await live()).toMatchObject({ speed: 'standard', canSetSpeed: true });
    expect((await json('POST', '/api/printers/1/speed', { speed: 'warp' })).status).toBe(400);
    expect((await json('POST', '/api/printers/1/speed', { speed: 'sport' })).status).toBe(204);
    expect(ha.calls.at(-1)).toEqual({
      domain: 'select',
      service: 'select_option',
      entityId: 'select.the_one_druckgeschwindigkeit',
      data: { entity_id: 'select.the_one_druckgeschwindigkeit', option: 'sport' },
    });
    expect((await live()).speed).toBe('sport');
  });

  it('Teile überspringen: mit Gerät und IDs, nie das letzte Teil', async () => {
    await connect();
    await linkPrinter();
    const objects = { '95': 'Halter links', '409': 'Halter rechts', '1463': 'Deckel' };
    // Echte Daten im Leerlauf: ein Teil, nichts überspringbar
    const idle = (await json<PrinterLiveResponse>('GET', '/api/printers/1/live')).body;
    expect(idle).toMatchObject({
      live: { objects: [{ id: '95', name: 'HolyCase V5.step', skipped: false }], canSkip: false },
    });

    ha.print('running', { slot: 1, objects });
    expect((await json('POST', '/api/printers/1/skip', { objects: ['999'] })).status).toBe(400);
    expect((await json('POST', '/api/printers/1/skip', { objects: ['95', '409'] })).status).toBe(
      204,
    );
    expect(ha.calls.at(-1)).toMatchObject({
      domain: 'bambu_lab',
      service: 'skip_objects',
      data: { device_id: DEVICE, objects: '95,409' },
    });

    const res = (await json<PrinterLiveResponse>('GET', '/api/printers/1/live')).body;
    expect(res).toMatchObject({
      live: {
        objects: [
          { id: '95', skipped: true },
          { id: '409', skipped: true },
          { id: '1463', skipped: false },
        ],
        canSkip: false, // nur noch ein Teil übrig
      },
    });
    const last = await json<{ error: string }>('POST', '/api/printers/1/skip', {
      objects: ['1463'],
    });
    expect(last.status).toBe(409);

    expect((await app().inject('/api/printers/1/plate')).statusCode).toBe(200);
  });

  it('übernimmt eine AMS-Spule in den Bestand und ordnet sie dem Slot zu', async () => {
    await connect();
    await linkPrinter();
    const res = await json<FilamentSpool & { error?: string }>('POST', '/api/ams-import', {
      printerId: 1,
      entityId: SLOT(3),
    });
    expect(res.status).toBe(201);
    const types = (await json<{ id: number; name: string }[]>('GET', '/api/filament-types')).body;
    const finishes = (await json<{ id: number; name: string }[]>('GET', '/api/finishes')).body;
    expect(res.body).toMatchObject({
      manufacturer: 'Bambu Lab',
      typeId: types.find((t) => t.name === 'PLA')!.id,
      finishId: finishes.find((f) => f.name === 'Normal')!.id,
      colorName: 'Dunkelblau',
      colorHex: '#0a2989',
      weightTotalG: 1000,
      weightRemainingG: 610, // 61 % laut AMS
      haTrayEntity: SLOT(3),
    });

    // Slot ist jetzt belegt – kein zweites Mal
    const again = await json<{ error: string }>('POST', '/api/ams-import', {
      printerId: 1,
      entityId: SLOT(3),
    });
    expect(again.status).toBe(409);

    const petg = await json<FilamentSpool>('POST', '/api/ams-import', {
      printerId: 1,
      entityId: SLOT(1),
    });
    expect(petg.body).toMatchObject({
      typeId: types.find((t) => t.name === 'PETG')!.id,
      colorName: 'Orange',
      weightRemainingG: 990,
    });
  });
});

describe('Bambu H3C mit AMS 3H und Hotend-Rack', () => {
  // Gekürzte echte Daten des H3C von Markus
  const P = 'printer';
  const e = (
    entityId: string,
    state: string,
    attributes: Record<string, unknown> = {},
    deviceId = P,
    deviceName = 'H3C_32X89B06B6A1200865',
    viaDeviceId: string | null = null,
  ): HaEntity => ({ entityId, state, attributes, deviceId, viaDeviceId, deviceName, model: 'H3C' });
  const tool = (
    n: number,
    state: string,
    extra: Record<string, unknown>,
    temp: string,
    target: string,
    h: string,
  ) => [
    e(
      `sensor.buro_h3c_hotendrack_printtool_${n}`,
      state,
      { tool: n, ams_slot: n, nozzle_diameter: 0.4, nozzle_type: 'hardened_steel', ...extra },
      'rack',
      'H3C_HotendRack',
      P,
    ),
    e(
      `sensor.buro_h3c_hotendrack_temperatur_von_printtool_${n}`,
      temp,
      {},
      'rack',
      'H3C_HotendRack',
      P,
    ),
    e(
      `sensor.buro_h3c_hotendrack_printtool_${n}_zieltemperatur`,
      target,
      {},
      'rack',
      'H3C_HotendRack',
      P,
    ),
    e(
      `sensor.buro_h3c_hotendrack_printtool_${n}_druckzeit`,
      h,
      { unit_of_measurement: 'h' },
      'rack',
      'H3C_HotendRack',
      P,
    ),
  ];
  const entities = [
    e('sensor.buro_h3c_printer_druckstatus', 'running'),
    e('binary_sensor.buro_h3c_printer_online', 'on'),
    e('sensor.buro_h3c_printer_temperatur_der_duse', '220'),
    e('sensor.buro_h3c_printer_zieltemperatur_der_duse', '220'),
    e('sensor.buro_h3c_printer_gesamtnutzung', '2.48', { unit_of_measurement: 'h' }),
    e(
      'sensor.buro_h3c_ams_3h_slot_1',
      'Bambu PLA Basic',
      {
        slot: 1,
        tray_uuid: 'x',
        name: 'Bambu PLA Basic',
        type: 'PLA',
        color: '#E4BD68FF',
        remain: 88,
        tray_weight: '1000',
        empty: false,
        active: false,
      },
      'ams',
      'H3C_32X89B06B6A1200865_AMS_3H',
      P,
    ),
    e(
      'sensor.buro_h3c_ams_3h_slot_9',
      'Bambu PLA Wood',
      {
        slot: 9,
        tray_uuid: 'y',
        name: 'Bambu PLA Wood',
        type: 'PLA',
        color: '#918669FF',
        remain: 100,
        tray_weight: '1000',
        empty: false,
        active: true,
      },
      'ams',
      'H3C_32X89B06B6A1200865_AMS_3H',
      P,
    ),
    ...[
      ['sensor.buro_h3c_ams_3h_temperatur_der_zone_1', '30.7', {}],
      ['sensor.buro_h3c_ams_3h_luftfeuchtigkeit_der_zone_1', '39', {}],
      ['binary_sensor.buro_h3c_ams_3h_trocknen', 'on', {}],
      ['sensor.buro_h3c_ams_3h_verbleibende_trocknungszeit', '1.5', { unit_of_measurement: 'h' }],
    ].map(([id, st, at]) =>
      e(
        id as string,
        st as string,
        at as Record<string, unknown>,
        'ams',
        'H3C_32X89B06B6A1200865_AMS_3H',
        P,
      ),
    ),
    ...tool(
      4,
      'docked',
      { color: '#FF9016FF', filament_name: 'Bambu PLA Basic', remaining_percent: 99 },
      '143',
      '40',
      '1.2',
    ),
    ...tool(
      7,
      'mounted',
      { color: '#FFFFFFFF', filament_name: 'Bambu PLA Basic', remaining_percent: 75 },
      '220',
      '220',
      '1.48',
    ),
  ];

  it('liest AMS 3H (neun Plätze als A…) und die Druckköpfe im Rack', () => {
    const live = parsePrinterLive(entities, P);
    expect(live.state).toBe('running');
    expect(live.nozzleTemp).toBe(220); // nicht die Temperatur eines Druckkopfs
    expect(live.ams.map((s) => s.label)).toEqual(['A1', 'A9']);
    expect(live.tools).toEqual([
      expect.objectContaining({
        tool: 4,
        status: 'docked',
        temp: 143,
        target: 40,
        hours: 1.2,
        amsSlot: 4,
        remainingPercent: 99,
        color: '#ff9016',
        nozzleDiameter: 0.4,
        nozzleType: 'hardened_steel',
      }),
      expect.objectContaining({
        tool: 7,
        status: 'mounted',
        temp: 220,
        target: 220,
        hours: 1.48,
        filamentName: 'Bambu PLA Basic',
      }),
    ]);
  });

  it('liest Trocknung und Luftfeuchte des AMS 3H', () => {
    const live = parsePrinterLive(entities, P);
    expect(live.amsUnits).toEqual([
      { letter: 'A', drying: true, dryingRemainingMin: 90, zones: [{ tempC: 30.7, humidity: 39 }] },
    ]);
    expect(live.tools.find((t) => t.tool === 4)?.slotLabel).toBeNull(); // A4 fehlt in den Testdaten
  });

  it('zeigt bei Druckern ohne Rack keine Druckköpfe', () => {
    expect(parsePrinterLive(toEntities(FIXTURE), DEVICE).tools).toEqual([]);
  });
});

describe('P3C: AMS am ersten Druckkopf und gespiegelte externe Spule', () => {
  const P = 'printer';
  const base = { viaDeviceId: P, model: 'AMS' };
  const slot = (
    dev: string,
    name: string,
    n: number,
    extra: Record<string, unknown> = {},
  ): HaEntity => ({
    entityId: `sensor.p3c_${dev}_slot_${n}`,
    state: 'x',
    attributes: {
      slot: n,
      tray_uuid: 'u',
      name: 'Bambu PLA Basic',
      type: 'PLA',
      color: '#E4BD68FF',
      remain: 77,
      tray_weight: '1000',
      empty: false,
      active: false,
      ...extra,
    },
    deviceId: dev,
    deviceName: name,
    ...base,
  });
  const tool = (n: number, attributes: Record<string, unknown>): HaEntity => ({
    entityId: `sensor.p3c_hotendrack_printtool_${n}`,
    state: 'docked',
    attributes: { tool: n, nozzle_diameter: 0.4, ...attributes },
    deviceId: 'rack',
    deviceName: 'P3C_HotendRack',
    ...base,
  });
  const entities: HaEntity[] = [
    {
      entityId: 'sensor.p3c_printer_druckstatus',
      state: 'running',
      attributes: {},
      deviceId: P,
      viaDeviceId: null,
      deviceName: 'P3C',
      model: 'P3C',
    },
    ...[1, 2, 3, 4].map((n) => slot('ams1', 'P3C_AMS_1', n)),
    ...[1, 2, 3, 4, 5, 6, 7].map((n) =>
      slot('ams3p', 'P3C_AMS_3P', n, n === 2 ? { active: true } : {}),
    ),
    {
      entityId: 'sensor.p3c_externalspool_externe_spule',
      state: 'x',
      attributes: {
        tray_uuid: 'u',
        name: 'Bambu PLA Basic',
        type: 'PLA',
        color: '#E4BD68FF',
        remain: 77,
        tray_weight: '1000',
        empty: false,
        active: false,
      },
      deviceId: 'ext',
      deviceName: 'P3C_ExternalSpool',
      ...base,
    },
    tool(1, { ams_id: 0, ams_slot: 3 }),
    tool(3, { ams_id: 32, ams_slot: 3 }),
  ];

  it('zeigt am ersten Druckkopf das AMS, an den anderen den Platz im AMS 3P', () => {
    const live = parsePrinterLive(entities, P);
    const t1 = live.tools.find((t) => t.tool === 1)!;
    expect(t1).toMatchObject({ attachedAms: 'A', slotLabel: 'A3' });
    expect(live.tools.find((t) => t.tool === 3)).toMatchObject({
      attachedAms: null,
      slotLabel: 'B3',
    });
  });

  it('blendet eine externe Spule aus, die nur den aktiven Platz spiegelt', () => {
    expect(parsePrinterLive(entities, P).ams.map((s) => s.label)).not.toContain('Extern');
    const own = entities.map((e) =>
      e.entityId.includes('externalspool')
        ? { ...e, attributes: { ...e.attributes, remain: 50 } }
        : e,
    );
    expect(parsePrinterLive(own, P).ams.map((s) => s.label)).toContain('Extern');
  });
});
