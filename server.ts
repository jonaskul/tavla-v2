import express, { Request, Response } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { createServer as createViteServer } from 'vite'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = Number(process.env.PORT) || 3000

app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Ensure uploads directory
const UPLOADS_DIR = path.join(__dirname, 'uploads')
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}

const storage = multer.memoryStorage()
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
})

const CP_TYPE_LABELS: Record<string, string> = {
  junction_box: 'Koblingsboks',
  outlet: 'Stikkontakt',
  light: 'Lampe/armatur',
  switch: 'Bryter',
  motor: 'Motor',
  other: 'Annet',
}

// In-memory data structures
interface Property {
  id: number
  name: string
  address: string
  created_at: string
}

interface Panel {
  id: number
  property_id: number
  name: string
  location: string
  rows: number
  modules_per_row: number
  notes?: string | null
  created_at: string
}

interface ModuleItem {
  id: number
  panel_id: number
  row: number
  position: number
  width: number
  type: string
  label?: string | null
  ampere?: number | null
  has_rcd: boolean
  circuit_id?: number | null
}

interface Circuit {
  id: number
  panel_id: number
  designation: string
  name: string
  room?: string | null
  cable_type?: string | null
  cross_section?: number | null
  conductor_count?: number | null
  length_m?: number | null
  notes?: string | null
  created_at: string
}

interface ConnectionPoint {
  id: number
  circuit_id: number
  type: string
  location: string
  notes?: string | null
  created_at: string
}

interface Equipment {
  id: number
  circuit_id: number
  type: string
  brand?: string | null
  model?: string | null
  watt?: number | null
  notes?: string | null
  created_at: string
}

interface FileItem {
  id: number
  connection_point_id?: number | null
  equipment_id?: number | null
  filename: string
  mimetype: string
  local_path: string
  r2_key?: string | null
  uploaded_at: string
  buffer?: Buffer
}

interface ChangeLogEntry {
  id: number
  circuit_id?: number | null
  connection_point_id?: number | null
  equipment_id?: number | null
  changed_by: string
  description: string
  changed_at: string
}

let nextId = 100

// Seed data
let properties: Property[] = [
  {
    id: 1,
    name: 'Storgata 14',
    address: 'Storgata 14, 0182 Oslo',
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
]

let panels: Panel[] = [
  {
    id: 1,
    property_id: 1,
    name: 'Hovedtavle',
    location: 'Teknisk rom kjeller',
    rows: 3,
    modules_per_row: 18,
    notes: 'Oppgradert sikringsskap med overspenningsvern og jordfeilautomater.',
    created_at: new Date(Date.now() - 25 * 86400000).toISOString(),
  },
]

let circuits: Circuit[] = [
  {
    id: 1,
    panel_id: 1,
    designation: '101',
    name: 'Lys og stikk stue',
    room: 'Stue',
    cable_type: 'PFXP',
    cross_section: 2.5,
    conductor_count: 3,
    length_m: 18,
    notes: 'Skjult forlegning i K-rør.',
    created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
  },
  {
    id: 2,
    panel_id: 1,
    designation: '102',
    name: 'Kjøkken stikk og hvitevarer',
    room: 'Kjøkken',
    cable_type: 'PFXP',
    cross_section: 2.5,
    conductor_count: 3,
    length_m: 12,
    notes: 'Egen kurs for benkestikk og oppvaskmaskin.',
    created_at: new Date(Date.now() - 19 * 86400000).toISOString(),
  },
  {
    id: 3,
    panel_id: 1,
    designation: '103',
    name: 'Elbillader garasje',
    room: 'Garasje',
    cable_type: 'PFSP',
    cross_section: 6.0,
    conductor_count: 3,
    length_m: 25,
    notes: 'Direkte forlagt kabel til garasjevegg.',
    created_at: new Date(Date.now() - 18 * 86400000).toISOString(),
  },
]

let modules: ModuleItem[] = [
  {
    id: 1,
    panel_id: 1,
    row: 0,
    position: 0,
    width: 2,
    type: 'rcd_breaker',
    label: '101 Lys stue',
    ampere: 16,
    has_rcd: true,
    circuit_id: 1,
  },
  {
    id: 2,
    panel_id: 1,
    row: 0,
    position: 2,
    width: 2,
    type: 'rcd_breaker',
    label: '102 Kjøkken',
    ampere: 16,
    has_rcd: true,
    circuit_id: 2,
  },
  {
    id: 3,
    panel_id: 1,
    row: 0,
    position: 4,
    width: 2,
    type: 'rcd_breaker',
    label: '103 Elbillader',
    ampere: 32,
    has_rcd: true,
    circuit_id: 3,
  },
  {
    id: 4,
    panel_id: 1,
    row: 0,
    position: 6,
    width: 2,
    type: 'surge_protection',
    label: 'Overspenningsvern',
    ampere: null,
    has_rcd: false,
    circuit_id: null,
  },
]

let connectionPoints: ConnectionPoint[] = [
  {
    id: 1,
    circuit_id: 1,
    type: 'outlet',
    location: 'Stue vestvegg ved TV',
    notes: 'Dobbelt stikkontakt påvegg',
    created_at: new Date(Date.now() - 15 * 86400000).toISOString(),
  },
  {
    id: 2,
    circuit_id: 1,
    type: 'switch',
    location: 'Stue inngangsdør',
    notes: 'Enpolet dimmer for takbelysning',
    created_at: new Date(Date.now() - 14 * 86400000).toISOString(),
  },
  {
    id: 3,
    circuit_id: 3,
    type: 'other',
    location: 'Garasjevegg øst',
    notes: 'Easee Home elbillader 22kW',
    created_at: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
]

let equipmentList: Equipment[] = [
  {
    id: 1,
    circuit_id: 3,
    type: 'ev_charger',
    brand: 'Easee',
    model: 'Home',
    watt: 7400,
    notes: 'Smart ladeboks med type 2 uttak',
    created_at: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
]

let filesList: FileItem[] = []

let changelogList: ChangeLogEntry[] = [
  {
    id: 1,
    circuit_id: 1,
    changed_by: 'system',
    description: 'Koblingspunkt opprettet: Stikkontakt – Stue vestvegg ved TV',
    changed_at: new Date(Date.now() - 15 * 86400000).toISOString(),
  },
  {
    id: 2,
    circuit_id: 1,
    changed_by: 'system',
    description: 'Koblingspunkt opprettet: Bryter – Stue inngangsdør',
    changed_at: new Date(Date.now() - 14 * 86400000).toISOString(),
  },
  {
    id: 3,
    circuit_id: 3,
    changed_by: 'system',
    description: 'Koblingspunkt opprettet: Annet – Garasjevegg øst',
    changed_at: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
]

// --- API Router ---
const api = express.Router()

api.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

// --- Properties ---
api.get('/properties', (_req, res) => {
  res.json(properties)
})

api.get('/properties/:id', (req, res) => {
  const prop = properties.find((p) => p.id === Number(req.params.id))
  if (!prop) return res.status(404).json({ detail: 'Property not found' })
  res.json(prop)
})

api.post('/properties', (req, res) => {
  const { name, address } = req.body
  if (!name || !address) return res.status(400).json({ detail: 'Name and address required' })
  const newProp: Property = {
    id: nextId++,
    name,
    address,
    created_at: new Date().toISOString(),
  }
  properties.push(newProp)
  res.status(200).json(newProp)
})

api.put('/properties/:id', (req, res) => {
  const prop = properties.find((p) => p.id === Number(req.params.id))
  if (!prop) return res.status(404).json({ detail: 'Property not found' })
  if (req.body.name !== undefined) prop.name = req.body.name
  if (req.body.address !== undefined) prop.address = req.body.address
  res.json(prop)
})

api.delete('/properties/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = properties.findIndex((p) => p.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Property not found' })
  const hasPanels = panels.some((p) => p.property_id === id)
  if (hasPanels) {
    return res.status(409).json({ detail: 'Cannot delete property that has panels' })
  }
  const [deleted] = properties.splice(index, 1)
  res.json(deleted)
})

// Nested panels under property
api.get('/properties/:id/panels', (req, res) => {
  const propId = Number(req.params.id)
  const prop = properties.find((p) => p.id === propId)
  if (!prop) return res.status(404).json({ detail: 'Property not found' })
  const result = panels.filter((p) => p.property_id === propId)
  res.json(result)
})

api.post('/properties/:id/panels', (req, res) => {
  const propId = Number(req.params.id)
  const prop = properties.find((p) => p.id === propId)
  if (!prop) return res.status(404).json({ detail: 'Property not found' })
  const { name, location, rows = 1, modules_per_row = 12, notes = null } = req.body
  const newPanel: Panel = {
    id: nextId++,
    property_id: propId,
    name,
    location,
    rows: Number(rows),
    modules_per_row: Number(modules_per_row),
    notes,
    created_at: new Date().toISOString(),
  }
  panels.push(newPanel)
  res.status(200).json(newPanel)
})

// --- Panels ---
api.get('/panels', (req, res) => {
  const propertyId = req.query.property_id ? Number(req.query.property_id) : null
  if (propertyId !== null) {
    return res.json(panels.filter((p) => p.property_id === propertyId))
  }
  res.json(panels)
})

api.get('/panels/:id', (req, res) => {
  const panel = panels.find((p) => p.id === Number(req.params.id))
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  res.json(panel)
})

api.post('/panels', (req, res) => {
  const { property_id, name, location, rows = 1, modules_per_row = 12, notes = null } = req.body
  const prop = properties.find((p) => p.id === Number(property_id))
  if (!prop) return res.status(404).json({ detail: 'Property not found' })
  const newPanel: Panel = {
    id: nextId++,
    property_id: Number(property_id),
    name,
    location,
    rows: Number(rows),
    modules_per_row: Number(modules_per_row),
    notes,
    created_at: new Date().toISOString(),
  }
  panels.push(newPanel)
  res.status(200).json(newPanel)
})

api.put('/panels/:id', (req, res) => {
  const panel = panels.find((p) => p.id === Number(req.params.id))
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  const { name, location, rows, modules_per_row, notes } = req.body
  if (name !== undefined) panel.name = name
  if (location !== undefined) panel.location = location
  if (rows !== undefined) panel.rows = Number(rows)
  if (modules_per_row !== undefined) panel.modules_per_row = Number(modules_per_row)
  if (notes !== undefined) panel.notes = notes
  res.json(panel)
})

api.delete('/panels/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = panels.findIndex((p) => p.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Panel not found' })
  const hasCircuits = circuits.some((c) => c.panel_id === id)
  if (hasCircuits) {
    return res.status(409).json({ detail: 'Cannot delete panel that has circuits' })
  }
  const [deleted] = panels.splice(index, 1)
  // Also clean up loose modules in this panel
  modules = modules.filter((m) => m.panel_id !== id)
  res.json(deleted)
})

// Nested circuits under panel
api.get('/panels/:id/circuits', (req, res) => {
  const panelId = Number(req.params.id)
  const panel = panels.find((p) => p.id === panelId)
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  const result = circuits.filter((c) => c.panel_id === panelId)
  res.json(result)
})

api.post('/panels/:id/circuits', (req, res) => {
  const panelId = Number(req.params.id)
  const panel = panels.find((p) => p.id === panelId)
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  const { designation, name, room, cable_type, cross_section, conductor_count, length_m, notes } = req.body
  const duplicate = circuits.find((c) => c.panel_id === panelId && c.designation === designation)
  if (duplicate) {
    return res.status(400).json({ detail: 'Circuit designation already used in this panel' })
  }
  const newCircuit: Circuit = {
    id: nextId++,
    panel_id: panelId,
    designation,
    name,
    room: room ?? null,
    cable_type: cable_type ?? null,
    cross_section: cross_section != null ? Number(cross_section) : null,
    conductor_count: conductor_count != null ? Number(conductor_count) : null,
    length_m: length_m != null ? Number(length_m) : null,
    notes: notes ?? null,
    created_at: new Date().toISOString(),
  }
  circuits.push(newCircuit)
  res.status(200).json(newCircuit)
})

// Nested modules under panel
api.get('/panels/:id/modules', (req, res) => {
  const panelId = Number(req.params.id)
  const panel = panels.find((p) => p.id === panelId)
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  const result = modules.filter((m) => m.panel_id === panelId)
  res.json(result)
})

api.post('/panels/:id/modules', (req, res) => {
  const panelId = Number(req.params.id)
  const panel = panels.find((p) => p.id === panelId)
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })

  const { row, position, width = 1, type, label, ampere, has_rcd = false, circuit_id } = req.body
  const rowNum = Number(row)
  const posNum = Number(position)
  const widthNum = Number(width)

  if (rowNum < 0 || rowNum >= panel.rows) {
    return res.status(400).json({ detail: 'Row out of bounds' })
  }
  if (posNum < 0 || posNum + widthNum > panel.modules_per_row) {
    return res.status(400).json({ detail: 'Position out of bounds' })
  }

  const existing = modules.filter((m) => m.panel_id === panelId && m.row === rowNum)
  for (const m of existing) {
    if (posNum < m.position + m.width && posNum + widthNum > m.position) {
      return res.status(409).json({ detail: 'Module overlaps with existing module' })
    }
  }

  const newModule: ModuleItem = {
    id: nextId++,
    panel_id: panelId,
    row: rowNum,
    position: posNum,
    width: widthNum,
    type,
    label: label ?? null,
    ampere: ampere != null ? Number(ampere) : null,
    has_rcd: Boolean(has_rcd),
    circuit_id: circuit_id != null ? Number(circuit_id) : null,
  }
  modules.push(newModule)
  res.status(200).json(newModule)
})

// --- Modules ---
api.put('/modules/:id', (req, res) => {
  const id = Number(req.params.id)
  const mod = modules.find((m) => m.id === id)
  if (!mod) return res.status(404).json({ detail: 'Module not found' })

  const { row, position, width, type, label, ampere, has_rcd, circuit_id } = req.body
  if (row !== undefined) mod.row = Number(row)
  if (position !== undefined) mod.position = Number(position)
  if (width !== undefined) mod.width = Number(width)
  if (type !== undefined) mod.type = type
  if (label !== undefined) mod.label = label
  if (ampere !== undefined) mod.ampere = ampere != null ? Number(ampere) : null
  if (has_rcd !== undefined) mod.has_rcd = Boolean(has_rcd)
  if (circuit_id !== undefined) mod.circuit_id = circuit_id != null ? Number(circuit_id) : null

  res.json(mod)
})

api.delete('/modules/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = modules.findIndex((m) => m.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Module not found' })
  const [deleted] = modules.splice(index, 1)
  res.json(deleted)
})

// --- Circuits ---
api.get('/circuits', (req, res) => {
  const panelId = req.query.panel_id ? Number(req.query.panel_id) : null
  if (panelId !== null) {
    return res.json(circuits.filter((c) => c.panel_id === panelId))
  }
  res.json(circuits)
})

api.get('/circuits/:id', (req, res) => {
  const circuit = circuits.find((c) => c.id === Number(req.params.id))
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  res.json(circuit)
})

api.post('/circuits', (req, res) => {
  const { panel_id, designation, name, room, cable_type, cross_section, conductor_count, length_m, notes } = req.body
  const panel = panels.find((p) => p.id === Number(panel_id))
  if (!panel) return res.status(404).json({ detail: 'Panel not found' })
  const duplicate = circuits.find((c) => c.panel_id === Number(panel_id) && c.designation === designation)
  if (duplicate) {
    return res.status(400).json({ detail: 'Circuit designation already used in this panel' })
  }
  const newCircuit: Circuit = {
    id: nextId++,
    panel_id: Number(panel_id),
    designation,
    name,
    room: room ?? null,
    cable_type: cable_type ?? null,
    cross_section: cross_section != null ? Number(cross_section) : null,
    conductor_count: conductor_count != null ? Number(conductor_count) : null,
    length_m: length_m != null ? Number(length_m) : null,
    notes: notes ?? null,
    created_at: new Date().toISOString(),
  }
  circuits.push(newCircuit)
  res.status(200).json(newCircuit)
})

api.put('/circuits/:id', (req, res) => {
  const circuit = circuits.find((c) => c.id === Number(req.params.id))
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  const { designation, name, room, cable_type, cross_section, conductor_count, length_m, notes } = req.body
  if (designation !== undefined) circuit.designation = designation
  if (name !== undefined) circuit.name = name
  if (room !== undefined) circuit.room = room
  if (cable_type !== undefined) circuit.cable_type = cable_type
  if (cross_section !== undefined) circuit.cross_section = cross_section != null ? Number(cross_section) : null
  if (conductor_count !== undefined) circuit.conductor_count = conductor_count != null ? Number(conductor_count) : null
  if (length_m !== undefined) circuit.length_m = length_m != null ? Number(length_m) : null
  if (notes !== undefined) circuit.notes = notes
  res.json(circuit)
})

api.delete('/circuits/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = circuits.findIndex((c) => c.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Circuit not found' })
  const hasCp = connectionPoints.some((cp) => cp.circuit_id === id)
  if (hasCp) {
    return res.status(409).json({ detail: 'Cannot delete circuit that has connection points' })
  }
  const [deleted] = circuits.splice(index, 1)
  // Clean up references in modules
  modules.forEach((m) => {
    if (m.circuit_id === id) m.circuit_id = null
  })
  res.json(deleted)
})

// Nested connection points under circuit
api.get('/circuits/:id/connection_points', (req, res) => {
  const circuitId = Number(req.params.id)
  const circuit = circuits.find((c) => c.id === circuitId)
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  const result = connectionPoints.filter((cp) => cp.circuit_id === circuitId)
  res.json(result)
})

api.post('/circuits/:id/connection_points', (req, res) => {
  const circuitId = Number(req.params.id)
  const circuit = circuits.find((c) => c.id === circuitId)
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })

  const { type, location, notes } = req.body
  const newCp: ConnectionPoint = {
    id: nextId++,
    circuit_id: circuitId,
    type,
    location,
    notes: notes ?? null,
    created_at: new Date().toISOString(),
  }
  connectionPoints.push(newCp)

  const typeLabel = CP_TYPE_LABELS[newCp.type] || newCp.type
  changelogList.unshift({
    id: nextId++,
    circuit_id: circuitId,
    changed_by: 'system',
    description: `Koblingspunkt opprettet: ${typeLabel} – ${newCp.location}`,
    changed_at: new Date().toISOString(),
  })

  res.status(200).json(newCp)
})

// Nested changelog under circuit
api.get('/circuits/:id/changelog', (req, res) => {
  const circuitId = Number(req.params.id)
  const circuit = circuits.find((c) => c.id === circuitId)
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  const list = changelogList
    .filter((cl) => cl.circuit_id === circuitId)
    .sort((a, b) => new Date(b.changed_at).getTime() - new Date(a.changed_at).getTime())
  res.json(list)
})

// --- Connection Points ---
api.get('/connection_points', (req, res) => {
  const circuitId = req.query.circuit_id ? Number(req.query.circuit_id) : null
  if (circuitId !== null) {
    return res.json(connectionPoints.filter((cp) => cp.circuit_id === circuitId))
  }
  res.json(connectionPoints)
})

api.get('/connection_points/:id', (req, res) => {
  const cp = connectionPoints.find((p) => p.id === Number(req.params.id))
  if (!cp) return res.status(404).json({ detail: 'Connection point not found' })
  res.json(cp)
})

api.post('/connection_points', (req, res) => {
  const { circuit_id, type, location, notes } = req.body
  const circuit = circuits.find((c) => c.id === Number(circuit_id))
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  const newCp: ConnectionPoint = {
    id: nextId++,
    circuit_id: Number(circuit_id),
    type,
    location,
    notes: notes ?? null,
    created_at: new Date().toISOString(),
  }
  connectionPoints.push(newCp)
  res.status(200).json(newCp)
})

api.put('/connection_points/:id', (req, res) => {
  const id = Number(req.params.id)
  const cp = connectionPoints.find((p) => p.id === id)
  if (!cp) return res.status(404).json({ detail: 'Connection point not found' })

  const { type, location, notes } = req.body
  if (type !== undefined) cp.type = type
  if (location !== undefined) cp.location = location
  if (notes !== undefined) cp.notes = notes

  const typeLabel = CP_TYPE_LABELS[cp.type] || cp.type
  changelogList.unshift({
    id: nextId++,
    circuit_id: cp.circuit_id,
    changed_by: 'system',
    description: `Koblingspunkt oppdatert: ${typeLabel} – ${cp.location}`,
    changed_at: new Date().toISOString(),
  })

  res.json(cp)
})

api.delete('/connection_points/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = connectionPoints.findIndex((p) => p.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Connection point not found' })

  const hasFiles = filesList.some((f) => f.connection_point_id === id)
  if (hasFiles) {
    return res.status(409).json({ detail: 'Cannot delete connection point that has files' })
  }

  const [cp] = connectionPoints.splice(index, 1)
  const typeLabel = CP_TYPE_LABELS[cp.type] || cp.type
  changelogList.unshift({
    id: nextId++,
    circuit_id: cp.circuit_id,
    changed_by: 'system',
    description: `Koblingspunkt slettet: ${typeLabel} – ${cp.location}`,
    changed_at: new Date().toISOString(),
  })

  res.json(cp)
})

api.get('/connection_points/:id/changelog', (req, res) => {
  const cpId = Number(req.params.id)
  const cp = connectionPoints.find((p) => p.id === cpId)
  if (!cp) return res.status(404).json({ detail: 'Connection point not found' })
  const list = changelogList
    .filter((cl) => cl.connection_point_id === cpId)
    .sort((a, b) => new Date(b.changed_at).getTime() - new Date(a.changed_at).getTime())
  res.json(list)
})

api.get('/connection_points/:id/files', (req, res) => {
  const cpId = Number(req.params.id)
  const cp = connectionPoints.find((p) => p.id === cpId)
  if (!cp) return res.status(404).json({ detail: 'Connection point not found' })
  const list = filesList.filter((f) => f.connection_point_id === cpId)
  res.json(list)
})

api.post('/connection_points/:id/files', upload.single('file'), (req: Request, res: Response) => {
  const cpId = Number(req.params.id)
  const cp = connectionPoints.find((p) => p.id === cpId)
  if (!cp) return res.status(404).json({ detail: 'Connection point not found' })

  const file = req.file
  if (!file) return res.status(400).json({ detail: 'No file uploaded' })

  const newFile: FileItem = {
    id: nextId++,
    connection_point_id: cpId,
    equipment_id: null,
    filename: file.originalname || 'fil',
    mimetype: file.mimetype,
    local_path: `/uploads/${file.originalname}`,
    r2_key: null,
    uploaded_at: new Date().toISOString(),
    buffer: file.buffer,
  }
  filesList.push(newFile)
  res.status(200).json(newFile)
})

// --- Equipment ---
api.get('/equipment', (req, res) => {
  const circuitId = req.query.circuit_id ? Number(req.query.circuit_id) : null
  if (circuitId !== null) {
    return res.json(equipmentList.filter((e) => e.circuit_id === circuitId))
  }
  res.json(equipmentList)
})

api.get('/equipment/:id', (req, res) => {
  const item = equipmentList.find((e) => e.id === Number(req.params.id))
  if (!item) return res.status(404).json({ detail: 'Equipment not found' })
  res.json(item)
})

api.post('/equipment', (req, res) => {
  const { circuit_id, type, brand, model, watt, notes } = req.body
  const circuit = circuits.find((c) => c.id === Number(circuit_id))
  if (!circuit) return res.status(404).json({ detail: 'Circuit not found' })
  const newItem: Equipment = {
    id: nextId++,
    circuit_id: Number(circuit_id),
    type,
    brand: brand ?? null,
    model: model ?? null,
    watt: watt != null ? Number(watt) : null,
    notes: notes ?? null,
    created_at: new Date().toISOString(),
  }
  equipmentList.push(newItem)
  res.status(200).json(newItem)
})

api.put('/equipment/:id', (req, res) => {
  const item = equipmentList.find((e) => e.id === Number(req.params.id))
  if (!item) return res.status(404).json({ detail: 'Equipment not found' })
  const { type, brand, model, watt, notes } = req.body
  if (type !== undefined) item.type = type
  if (brand !== undefined) item.brand = brand
  if (model !== undefined) item.model = model
  if (watt !== undefined) item.watt = watt != null ? Number(watt) : null
  if (notes !== undefined) item.notes = notes
  res.json(item)
})

api.delete('/equipment/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = equipmentList.findIndex((e) => e.id === id)
  if (index === -1) return res.status(404).json({ detail: 'Equipment not found' })
  const [deleted] = equipmentList.splice(index, 1)
  res.json(deleted)
})

// --- Files ---
api.get('/files', (req, res) => {
  const cpId = req.query.connection_point_id ? Number(req.query.connection_point_id) : null
  const equipId = req.query.equipment_id ? Number(req.query.equipment_id) : null
  let list = filesList
  if (cpId !== null) list = list.filter((f) => f.connection_point_id === cpId)
  if (equipId !== null) list = list.filter((f) => f.equipment_id === equipId)
  res.json(list)
})

api.get('/files/:id', (req, res) => {
  const file = filesList.find((f) => f.id === Number(req.params.id))
  if (!file) return res.status(404).json({ detail: 'File not found' })
  res.json(file)
})

api.get('/files/:id/content', (req, res) => {
  const file = filesList.find((f) => f.id === Number(req.params.id))
  if (!file) return res.status(404).json({ detail: 'File not found' })
  if (file.buffer) {
    res.setHeader('Content-Type', file.mimetype)
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`)
    return res.send(file.buffer)
  }
  res.status(404).json({ detail: 'File not found on disk' })
})

api.post('/files', upload.single('file'), (req: Request, res: Response) => {
  const file = req.file
  if (!file) return res.status(400).json({ detail: 'No file uploaded' })
  const cpId = req.body.connection_point_id ? Number(req.body.connection_point_id) : null
  const equipId = req.body.equipment_id ? Number(req.body.equipment_id) : null

  const newFile: FileItem = {
    id: nextId++,
    connection_point_id: cpId,
    equipment_id: equipId,
    filename: file.originalname || 'fil',
    mimetype: file.mimetype,
    local_path: `/uploads/${file.originalname}`,
    r2_key: null,
    uploaded_at: new Date().toISOString(),
    buffer: file.buffer,
  }
  filesList.push(newFile)
  res.status(200).json(newFile)
})

api.post('/files/upload', upload.single('file'), (req: Request, res: Response) => {
  const file = req.file
  if (!file) return res.status(400).json({ detail: 'No file uploaded' })
  const cpId = req.query.connection_point_id ? Number(req.query.connection_point_id) : null
  const equipId = req.query.equipment_id ? Number(req.query.equipment_id) : null

  const newFile: FileItem = {
    id: nextId++,
    connection_point_id: cpId,
    equipment_id: equipId,
    filename: file.originalname || 'fil',
    mimetype: file.mimetype,
    local_path: `/uploads/${file.originalname}`,
    r2_key: null,
    uploaded_at: new Date().toISOString(),
    buffer: file.buffer,
  }
  filesList.push(newFile)
  res.status(200).json(newFile)
})

api.delete('/files/:id', (req, res) => {
  const id = Number(req.params.id)
  const index = filesList.findIndex((f) => f.id === id)
  if (index === -1) return res.status(404).json({ detail: 'File not found' })
  const [deleted] = filesList.splice(index, 1)
  res.json(deleted)
})

// --- Changelog ---
api.get('/changelog', (req, res) => {
  const circuitId = req.query.circuit_id ? Number(req.query.circuit_id) : null
  const cpId = req.query.connection_point_id ? Number(req.query.connection_point_id) : null
  const equipId = req.query.equipment_id ? Number(req.query.equipment_id) : null

  let list = changelogList
  if (circuitId !== null) list = list.filter((cl) => cl.circuit_id === circuitId)
  if (cpId !== null) list = list.filter((cl) => cl.connection_point_id === cpId)
  if (equipId !== null) list = list.filter((cl) => cl.equipment_id === equipId)
  res.json(list)
})

api.get('/changelog/:id', (req, res) => {
  const entry = changelogList.find((cl) => cl.id === Number(req.params.id))
  if (!entry) return res.status(404).json({ detail: 'Changelog entry not found' })
  res.json(entry)
})

api.post('/changelog', (req, res) => {
  const { circuit_id, connection_point_id, equipment_id, changed_by = 'system', description } = req.body
  if (!description) return res.status(400).json({ detail: 'Description required' })
  if (!circuit_id && !connection_point_id && !equipment_id) {
    return res.status(400).json({ detail: 'At least one entity ID required' })
  }
  const newEntry: ChangeLogEntry = {
    id: nextId++,
    circuit_id: circuit_id != null ? Number(circuit_id) : null,
    connection_point_id: connection_point_id != null ? Number(connection_point_id) : null,
    equipment_id: equipment_id != null ? Number(equipment_id) : null,
    changed_by,
    description,
    changed_at: new Date().toISOString(),
  }
  changelogList.unshift(newEntry)
  res.status(200).json(newEntry)
})

// --- Export ---
api.get('/export/:property_id', (req, res) => {
  const propId = Number(req.params.property_id)
  const prop = properties.find((p) => p.id === propId)
  if (!prop) return res.status(404).json({ detail: 'Property not found' })

  const propPanels = panels.filter((p) => p.property_id === propId)
  const result = {
    id: prop.id,
    name: prop.name,
    address: prop.address,
    created_at: prop.created_at,
    panels: propPanels.map((panel) => {
      const panelCircuits = circuits.filter((c) => c.panel_id === panel.id)
      return {
        id: panel.id,
        name: panel.name,
        location: panel.location,
        rows: panel.rows,
        modules_per_row: panel.modules_per_row,
        notes: panel.notes,
        circuits: panelCircuits.map((circuit) => {
          const cps = connectionPoints.filter((cp) => cp.circuit_id === circuit.id)
          const equip = equipmentList.filter((e) => e.circuit_id === circuit.id)
          return {
            id: circuit.id,
            designation: circuit.designation,
            name: circuit.name,
            room: circuit.room,
            cable_type: circuit.cable_type,
            cross_section: circuit.cross_section,
            conductor_count: circuit.conductor_count,
            length_m: circuit.length_m,
            notes: circuit.notes,
            connection_points: cps.map((cp) => ({
              id: cp.id,
              type: cp.type,
              location: cp.location,
            })),
            equipment: equip.map((e) => ({
              id: e.id,
              type: e.type,
              brand: e.brand,
              model: e.model,
            })),
          }
        }),
      }
    }),
  }
  res.json(result)
})

// Mount API routes
app.use('/api', api)

// Setup Vite or Static File Serving
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production'

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    app.use(express.static(path.join(__dirname, 'dist')))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'))
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`)
  })
}

startServer()
