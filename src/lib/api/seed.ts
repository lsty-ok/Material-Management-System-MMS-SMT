import {
  AdjustmentRecord,
  AlertRecord,
  AuditTrail,
  BomItem,
  Category,
  IncomingRecord,
  IssueToLine,
  KittingHeader,
  Location,
  Machine,
  Material,
  Model,
  NotificationRecord,
  PartNumber,
  ProductionRequest,
  QrLabel,
  ReturnRecord,
  Role,
  StockByLocation,
  StockLock,
  StockMovement,
  StockSerial,
  Supplier,
  TraceDetail,
  TraceHeader,
  UsageRecord,
  User,
} from '../../types/mms';
import { getPermissionsForRole } from './rbac';

export interface MmsDatabaseState {
  roles: Role[];
  users: User[];
  categories: Category[];
  suppliers: Supplier[];
  materials: Material[];
  partNumbers: PartNumber[];
  locations: Location[];
  machines: Machine[];
  models: Model[];
  boms: BomItem[];
  stockByLocation: StockByLocation[];
  stockLocks: StockLock[];
  stockSerials: StockSerial[];
  incoming: IncomingRecord[];
  productionRequests: ProductionRequest[];
  kittings: KittingHeader[];
  qrLabels: QrLabel[];
  issues: IssueToLine[];
  stockMovements: StockMovement[];
  usages: UsageRecord[];
  returns: ReturnRecord[];
  adjustments: AdjustmentRecord[];
  traceHeaders: TraceHeader[];
  traceDetails: TraceDetail[];
  alerts: AlertRecord[];
  notifications: NotificationRecord[];
  auditTrails: AuditTrail[];
  sequences: {
    qr: number;
    pr: number;
    kit: number;
    iss: number;
    inc: number;
    audit: number;
  };
}

export function createSeedState(): MmsDatabaseState {
  const roles: Role[] = [
    { id: 'role-admin', code: 'ADMIN', name: 'Administrator', permissions: getPermissionsForRole('ADMIN') },
    { id: 'role-ppic', code: 'PPIC', name: 'PPIC / Planner', permissions: getPermissionsForRole('PPIC') },
    { id: 'role-wh', code: 'WAREHOUSE', name: 'Warehouse Operator', permissions: getPermissionsForRole('WAREHOUSE') },
    { id: 'role-line', code: 'LINE', name: 'Line Operator', permissions: getPermissionsForRole('LINE') },
    { id: 'role-mgmt', code: 'MANAGEMENT', name: 'Management Viewer', permissions: getPermissionsForRole('MANAGEMENT') },
  ];

  const users: User[] = [
    {
      id: 'usr-admin',
      username: 'admin',
      fullName: 'Budi Santoso',
      email: 'budi.admin@smt-plant.id',
      roleId: 'role-admin',
      roleCode: 'ADMIN',
      assignedLineId: null,
      isActive: true,
      createdAt: '2026-10-01T01:00:00.000Z',
    },
    {
      id: 'usr-ppic',
      username: 'ppic',
      fullName: 'Siti Rahmawati',
      email: 'siti.ppic@smt-plant.id',
      roleId: 'role-ppic',
      roleCode: 'PPIC',
      assignedLineId: null,
      isActive: true,
      createdAt: '2026-10-01T01:05:00.000Z',
    },
    {
      id: 'usr-wh',
      username: 'warehouse',
      fullName: 'Andi Wijaya',
      email: 'andi.wh@smt-plant.id',
      roleId: 'role-wh',
      roleCode: 'WAREHOUSE',
      assignedLineId: null,
      isActive: true,
      createdAt: '2026-10-01T01:10:00.000Z',
    },
    {
      id: 'usr-line1',
      username: 'line1',
      fullName: 'Rudi Hartono',
      email: 'rudi.line1@smt-plant.id',
      roleId: 'role-line',
      roleCode: 'LINE',
      assignedLineId: 'loc-smt-01',
      isActive: true,
      createdAt: '2026-10-01T01:15:00.000Z',
    },
    {
      id: 'usr-line2',
      username: 'line2',
      fullName: 'Dewi Lestari',
      email: 'dewi.line2@smt-plant.id',
      roleId: 'role-line',
      roleCode: 'LINE',
      assignedLineId: 'loc-smt-02',
      isActive: true,
      createdAt: '2026-10-01T01:16:00.000Z',
    },
    {
      id: 'usr-mgmt',
      username: 'management',
      fullName: 'Hendra Gunawan',
      email: 'hendra.mgmt@smt-plant.id',
      roleId: 'role-mgmt',
      roleCode: 'MANAGEMENT',
      assignedLineId: null,
      isActive: true,
      createdAt: '2026-10-01T01:20:00.000Z',
    },
  ];

  const categories: Category[] = [
    { id: 'cat-res', code: 'RES', name: 'Chip Resistor SMD', isActive: true },
    { id: 'cat-cap', code: 'CAP', name: 'MLCC Capacitor SMD', isActive: true },
    { id: 'cat-ic', code: 'IC', name: 'Semiconductor / IC / MCU', isActive: true },
    { id: 'cat-conn', code: 'CONN', name: 'Connector & Header', isActive: true },
    { id: 'cat-ind', code: 'IND', name: 'Inductor, Diode & Consumable', isActive: true },
  ];

  const suppliers: Supplier[] = [
    { id: 'sup-yageo', code: 'SUP-YAGEO', name: 'Yageo Electronics', contact: 'sales@yageo-dist.id', isActive: true },
    { id: 'sup-murata', code: 'SUP-MURATA', name: 'Murata Manufacturing', contact: 'order@murata-asia.com', isActive: true },
    { id: 'sup-ti', code: 'SUP-TI', name: 'Texas Instruments Asia', contact: 'supply@ti-semi.com', isActive: true },
    { id: 'sup-hirose', code: 'SUP-HIROSE', name: 'Hirose Electric', contact: 'cs@hirose-conn.id', isActive: true },
  ];

  const locations: Location[] = [
    { id: 'loc-wh-a1', code: 'WH-A1', name: 'Gudang Utama Rak A1', type: 'WAREHOUSE', parentId: null, isActive: true },
    { id: 'loc-wh-a2', code: 'WH-A2', name: 'Gudang Utama Rak A2', type: 'WAREHOUSE', parentId: null, isActive: true },
    { id: 'loc-wh-msd', code: 'WH-MSD', name: 'Dry Cabinet MSD', type: 'WAREHOUSE', parentId: null, isActive: true },
    { id: 'loc-smt-01', code: 'SMT-01', name: 'Line SMT 01 (Mainboard)', type: 'LINE', parentId: null, isActive: true },
    { id: 'loc-smt-02', code: 'SMT-02', name: 'Line SMT 02 (Power)', type: 'LINE', parentId: null, isActive: true },
    { id: 'loc-smt-03', code: 'SMT-03', name: 'Line SMT 03 (High-Speed)', type: 'LINE', parentId: null, isActive: true },
    { id: 'loc-area-kit', code: 'AREA-KIT', name: 'Area Staging Kitting', type: 'AREA', parentId: null, isActive: true },
    { id: 'loc-area-ret', code: 'AREA-RET', name: 'Area Karantina Return', type: 'AREA', parentId: null, isActive: true },
  ];

  const machines: Machine[] = [
    { id: 'mch-1a', code: 'MOUNTER-1A', name: 'Fuji NXT III #1A', lineLocationId: 'loc-smt-01', isActive: true },
    { id: 'mch-1b', code: 'MOUNTER-1B', name: 'Fuji NXT III #1B', lineLocationId: 'loc-smt-01', isActive: true },
    { id: 'mch-2a', code: 'MOUNTER-2A', name: 'Panasonic NPM-W2 #2A', lineLocationId: 'loc-smt-02', isActive: true },
    { id: 'mch-2b', code: 'PRINTER-2A', name: 'DEK Horizon Stencil #2A', lineLocationId: 'loc-smt-02', isActive: true },
    { id: 'mch-3a', code: 'MOUNTER-3A', name: 'Yamaha YSM20R #3A', lineLocationId: 'loc-smt-03', isActive: true },
  ];

  const rawParts: Array<{
    code: string;
    name: string;
    partNo: string;
    desc: string;
    catId: string;
    supId: string;
    uom: string;
    minStock: number;
    serialized?: boolean;
  }> = [
    { code: 'MAT-001', name: 'Resistor 0402 10K Ohm 1%', partNo: 'RC0402FR-0710KL', desc: 'Chip Resistor 0402 10K 1% Reel', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 5000 },
    { code: 'MAT-002', name: 'Resistor 0402 1K Ohm 1%', partNo: 'RC0402FR-071KL', desc: 'Chip Resistor 0402 1K 1% Reel', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 4000 },
    { code: 'MAT-003', name: 'Resistor 0402 100 Ohm 1%', partNo: 'RC0402FR-07100RL', desc: 'Chip Resistor 0402 100R 1%', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 3000 },
    { code: 'MAT-004', name: 'Resistor 0603 4.7K Ohm', partNo: 'RC0603FR-074K7L', desc: 'Chip Resistor 0603 4.7K Pull-up', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 3000 },
    { code: 'MAT-005', name: 'Resistor 0805 0 Ohm Jumper', partNo: 'RC0805JR-070RL', desc: 'Zero Ohm Jumper 0805', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 2500 },
    { code: 'MAT-006', name: 'Resistor 1206 0.1 Ohm Shunt', partNo: 'RL1206FR-070R1L', desc: 'Current Sense Resistor 1206', catId: 'cat-res', supId: 'sup-yageo', uom: 'PCS', minStock: 1000 },
    { code: 'MAT-007', name: 'MLCC 0402 100nF 16V X7R', partNo: 'GRM155R71C104KA88', desc: 'Decoupling Cap 100nF 0402', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 8000 },
    { code: 'MAT-008', name: 'MLCC 0402 10nF 50V X7R', partNo: 'GRM155R71H103KA88', desc: 'MLCC Cap 10nF 0402', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 4000 },
    { code: 'MAT-009', name: 'MLCC 0603 1uF 25V X5R', partNo: 'GRM188R61E105KA12', desc: 'MLCC Cap 1uF 0603', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 3500 },
    { code: 'MAT-010', name: 'MLCC 0805 10uF 25V X5R', partNo: 'GRM21BR61E106KA73', desc: 'Bulk MLCC Cap 10uF 0805', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 2000 },
    { code: 'MAT-011', name: 'MLCC 1206 22uF 16V X5R', partNo: 'GRM31CR61C226KE15', desc: 'Power Rail Cap 22uF 1206', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 1200 },
    { code: 'MAT-012', name: 'MLCC 0402 22pF 50V C0G', partNo: 'GRM1555C1H220JA01', desc: 'Crystal Load Cap 22pF', catId: 'cat-cap', supId: 'sup-murata', uom: 'PCS', minStock: 3000 },
    { code: 'MAT-013', name: 'MCU ARM Cortex-M4 LQFP-64', partNo: 'STM32F405RGT6', desc: 'Main Controller MCU LQFP64 (MSD)', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 400, serialized: true },
    { code: 'MAT-014', name: 'Buck Converter 3A SOT23-6', partNo: 'TPS54302DDCR', desc: 'Step-Down DC/DC Regulator 28V 3A', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 600 },
    { code: 'MAT-015', name: 'LDO Regulator 3.3V 500mA', partNo: 'TLV75533PDBVR', desc: 'Low Dropout Linear Reg 3.3V', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 1000 },
    { code: 'MAT-016', name: 'RS-485 Transceiver SOIC-8', partNo: 'SN65HVD72DR', desc: 'Industrial RS485 Transceiver', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 500 },
    { code: 'MAT-017', name: 'CAN FD Transceiver SOIC-8', partNo: 'TCAN1042DRQ1', desc: 'Automotive CAN Bus IC', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 450 },
    { code: 'MAT-018', name: 'EEPROM I2C 64Kbit SOIC-8', partNo: 'AT24C64D-SSHM', desc: 'Serial EEPROM Memory', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 700 },
    { code: 'MAT-019', name: 'ESD Protection Array', partNo: 'TPD4E05U06DQAR', desc: '4-Channel ESD Diode Array', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 1500 },
    { code: 'MAT-020', name: 'Dual Op-Amp Rail-to-Rail', partNo: 'OPA2376AIDR', desc: 'Precision Dual Op-Amp', catId: 'cat-ic', supId: 'sup-ti', uom: 'PCS', minStock: 350, serialized: true },
    { code: 'MAT-021', name: 'USB Type-C Receptacle SMD', partNo: 'CX90B-16P', desc: 'USB-C 16-Pin Mid-Mount', catId: 'cat-conn', supId: 'sup-hirose', uom: 'PCS', minStock: 600 },
    { code: 'MAT-022', name: 'Board-to-Board Header 20P', partNo: 'DF40C-20DP-0.4V', desc: 'Fine Pitch 0.4mm Header 20P', catId: 'cat-conn', supId: 'sup-hirose', uom: 'PCS', minStock: 500 },
    { code: 'MAT-023', name: 'JST GH 4-Pin Right Angle', partNo: 'SM04B-GHS-TB', desc: '4-Pin Wire-to-Board Header', catId: 'cat-conn', supId: 'sup-hirose', uom: 'PCS', minStock: 800 },
    { code: 'MAT-024', name: 'MicroSD Card Slot Push-Push', partNo: 'DM3AT-SF-PEJM5', desc: 'MicroSD Hinged Connector', catId: 'cat-conn', supId: 'sup-hirose', uom: 'PCS', minStock: 300 },
    { code: 'MAT-025', name: 'Power Inductor 4.7uH 4A', partNo: 'DFE252012F-4R7M', desc: 'Shielded Power Inductor 2520', catId: 'cat-ind', supId: 'sup-murata', uom: 'PCS', minStock: 1000 },
    { code: 'MAT-026', name: 'Ferrite Bead 0603 600 Ohm', partNo: 'BLM18PG601SN1D', desc: 'EMI Suppression Bead 0603', catId: 'cat-ind', supId: 'sup-murata', uom: 'PCS', minStock: 3000 },
    { code: 'MAT-027', name: 'Schottky Diode 40V 2A SMA', partNo: 'SS24-E3/52T', desc: 'Power Schottky Rectifier', catId: 'cat-ind', supId: 'sup-yageo', uom: 'PCS', minStock: 1200 },
    { code: 'MAT-028', name: 'LED Indicator Green 0603', partNo: 'LTST-C190KGKT', desc: 'SMD Green Status LED 0603', catId: 'cat-ind', supId: 'sup-yageo', uom: 'PCS', minStock: 2500 },
    { code: 'MAT-029', name: 'Crystal 8MHz 3225 SMD', partNo: 'ABM8G-8.000MHZ', desc: 'Quartz Crystal 8.000MHz 18pF', catId: 'cat-ind', supId: 'sup-murata', uom: 'PCS', minStock: 800 },
    { code: 'MAT-030', name: 'Solder Paste SAC305 Type 4', partNo: 'SAC305-T4-500G', desc: 'Lead-Free Solder Paste Jar 500g', catId: 'cat-ind', supId: 'sup-yageo', uom: 'JAR', minStock: 15 },
  ];

  const materials: Material[] = rawParts.map((p, idx) => ({
    id: `mat-${String(idx + 1).padStart(3, '0')}`,
    code: p.code,
    name: p.name,
    categoryId: p.catId,
    supplierId: p.supId,
    uom: p.uom,
    isActive: true,
  }));

  const partNumbers: PartNumber[] = rawParts.map((p, idx) => ({
    id: `pn-${String(idx + 1).padStart(3, '0')}`,
    partNo: p.partNo,
    materialId: `mat-${String(idx + 1).padStart(3, '0')}`,
    description: p.desc,
    minStock: p.minStock,
    isSerialized: Boolean(p.serialized),
    isActive: true,
  }));

  const models: Model[] = [
    { id: 'mod-ctrl-x1', code: 'CTRL-X1-REV3', name: 'Industrial Controller Board X1', isActive: true },
    { id: 'mod-pwr-s2', code: 'PWR-S2-REV2', name: 'Smart Power Module S2', isActive: true },
  ];

  // BOM untuk 2 Model
  const boms: BomItem[] = [
    // CTRL-X1-REV3 (10 komponen utama)
    { id: 'bom-101', modelId: 'mod-ctrl-x1', partNumberId: 'pn-001', qtyPer: 12, refDesignator: 'R1-R12' },
    { id: 'bom-102', modelId: 'mod-ctrl-x1', partNumberId: 'pn-002', qtyPer: 6, refDesignator: 'R13-R18' },
    { id: 'bom-103', modelId: 'mod-ctrl-x1', partNumberId: 'pn-007', qtyPer: 14, refDesignator: 'C1-C14' },
    { id: 'bom-104', modelId: 'mod-ctrl-x1', partNumberId: 'pn-009', qtyPer: 4, refDesignator: 'C15-C18' },
    { id: 'bom-105', modelId: 'mod-ctrl-x1', partNumberId: 'pn-012', qtyPer: 2, refDesignator: 'C19,C20' },
    { id: 'bom-106', modelId: 'mod-ctrl-x1', partNumberId: 'pn-013', qtyPer: 1, refDesignator: 'U1' },
    { id: 'bom-107', modelId: 'mod-ctrl-x1', partNumberId: 'pn-015', qtyPer: 1, refDesignator: 'U2' },
    { id: 'bom-108', modelId: 'mod-ctrl-x1', partNumberId: 'pn-016', qtyPer: 1, refDesignator: 'U3' },
    { id: 'bom-109', modelId: 'mod-ctrl-x1', partNumberId: 'pn-021', qtyPer: 1, refDesignator: 'J1' },
    { id: 'bom-110', modelId: 'mod-ctrl-x1', partNumberId: 'pn-029', qtyPer: 1, refDesignator: 'Y1' },

    // PWR-S2-REV2 (8 komponen)
    { id: 'bom-201', modelId: 'mod-pwr-s2', partNumberId: 'pn-001', qtyPer: 4, refDesignator: 'R1-R4' },
    { id: 'bom-202', modelId: 'mod-pwr-s2', partNumberId: 'pn-006', qtyPer: 2, refDesignator: 'RS1,RS2' },
    { id: 'bom-203', modelId: 'mod-pwr-s2', partNumberId: 'pn-007', qtyPer: 6, refDesignator: 'C1-C6' },
    { id: 'bom-204', modelId: 'mod-pwr-s2', partNumberId: 'pn-010', qtyPer: 4, refDesignator: 'C7-C10' },
    { id: 'bom-205', modelId: 'mod-pwr-s2', partNumberId: 'pn-011', qtyPer: 2, refDesignator: 'C11,C12' },
    { id: 'bom-206', modelId: 'mod-pwr-s2', partNumberId: 'pn-014', qtyPer: 2, refDesignator: 'U1,U2' },
    { id: 'bom-207', modelId: 'mod-pwr-s2', partNumberId: 'pn-025', qtyPer: 2, refDesignator: 'L1,L2' },
    { id: 'bom-208', modelId: 'mod-pwr-s2', partNumberId: 'pn-027', qtyPer: 2, refDesignator: 'D1,D2' },
  ];

  // Stock by location with multiple lots & aging dates (FIFO)
  // Intentionally set pn-013 (STM32F405), pn-021 (USB-C), pn-030 (Solder Paste) below minStock so Shortage Alerts appear cleanly
  const stockByLocation: StockByLocation[] = [
    { id: 'sbl-001', partNumberId: 'pn-001', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2610-A', qty: 15000, receivedAt: '2026-10-05T03:00:00.000Z' },
    { id: 'sbl-002', partNumberId: 'pn-001', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-B', qty: 20000, receivedAt: '2026-11-12T04:30:00.000Z' },
    { id: 'sbl-003', partNumberId: 'pn-002', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2610-C', qty: 12000, receivedAt: '2026-10-18T02:00:00.000Z' },
    { id: 'sbl-004', partNumberId: 'pn-003', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-D', qty: 9500, receivedAt: '2026-11-01T02:00:00.000Z' },
    { id: 'sbl-005', partNumberId: 'pn-004', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-E', qty: 8000, receivedAt: '2026-11-05T02:00:00.000Z' },
    { id: 'sbl-006', partNumberId: 'pn-005', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-F', qty: 6500, receivedAt: '2026-11-10T02:00:00.000Z' },
    { id: 'sbl-007', partNumberId: 'pn-006', locationId: 'loc-wh-a2', lotNo: 'LOT-Y2611-G', qty: 2400, receivedAt: '2026-11-15T02:00:00.000Z' },
    { id: 'sbl-008', partNumberId: 'pn-007', locationId: 'loc-wh-a1', lotNo: 'LOT-M2609-A', qty: 18000, receivedAt: '2026-09-20T05:00:00.000Z' },
    { id: 'sbl-009', partNumberId: 'pn-007', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-B', qty: 25000, receivedAt: '2026-11-18T06:00:00.000Z' },
    { id: 'sbl-010', partNumberId: 'pn-008', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-C', qty: 10000, receivedAt: '2026-11-08T03:00:00.000Z' },
    { id: 'sbl-011', partNumberId: 'pn-009', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-D', qty: 9200, receivedAt: '2026-11-14T03:00:00.000Z' },
    { id: 'sbl-012', partNumberId: 'pn-010', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-E', qty: 5400, receivedAt: '2026-11-19T03:00:00.000Z' },
    { id: 'sbl-013', partNumberId: 'pn-011', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-F', qty: 3200, receivedAt: '2026-11-20T03:00:00.000Z' },
    { id: 'sbl-014', partNumberId: 'pn-012', locationId: 'loc-wh-a2', lotNo: 'LOT-M2611-G', qty: 6800, receivedAt: '2026-11-21T03:00:00.000Z' },
    // pn-013 below minStock (400) -> 280 pcs
    { id: 'sbl-015', partNumberId: 'pn-013', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2610-M1', qty: 180, receivedAt: '2026-10-12T04:00:00.000Z' },
    { id: 'sbl-016', partNumberId: 'pn-013', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-M2', qty: 100, receivedAt: '2026-11-22T04:00:00.000Z' },
    { id: 'sbl-017', partNumberId: 'pn-014', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-B1', qty: 1500, receivedAt: '2026-11-04T04:00:00.000Z' },
    { id: 'sbl-018', partNumberId: 'pn-015', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-L1', qty: 2600, receivedAt: '2026-11-09T04:00:00.000Z' },
    { id: 'sbl-019', partNumberId: 'pn-016', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-R1', qty: 1400, receivedAt: '2026-11-11T04:00:00.000Z' },
    { id: 'sbl-020', partNumberId: 'pn-017', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-C1', qty: 900, receivedAt: '2026-11-13T04:00:00.000Z' },
    { id: 'sbl-021', partNumberId: 'pn-018', locationId: 'loc-wh-a2', lotNo: 'LOT-TI2611-E1', qty: 1900, receivedAt: '2026-11-16T04:00:00.000Z' },
    { id: 'sbl-022', partNumberId: 'pn-019', locationId: 'loc-wh-a2', lotNo: 'LOT-TI2611-E2', qty: 3400, receivedAt: '2026-11-17T04:00:00.000Z' },
    { id: 'sbl-023', partNumberId: 'pn-020', locationId: 'loc-wh-msd', lotNo: 'LOT-TI2611-O1', qty: 750, receivedAt: '2026-11-21T04:00:00.000Z' },
    // pn-021 below minStock (600) -> 320 pcs
    { id: 'sbl-024', partNumberId: 'pn-021', locationId: 'loc-wh-a2', lotNo: 'LOT-HR2610-U1', qty: 320, receivedAt: '2026-10-25T02:00:00.000Z' },
    { id: 'sbl-025', partNumberId: 'pn-022', locationId: 'loc-wh-a2', lotNo: 'LOT-HR2611-H1', qty: 1100, receivedAt: '2026-11-14T02:00:00.000Z' },
    { id: 'sbl-026', partNumberId: 'pn-023', locationId: 'loc-wh-a2', lotNo: 'LOT-HR2611-J1', qty: 2100, receivedAt: '2026-11-15T02:00:00.000Z' },
    { id: 'sbl-027', partNumberId: 'pn-024', locationId: 'loc-wh-a2', lotNo: 'LOT-HR2611-S1', qty: 650, receivedAt: '2026-11-19T02:00:00.000Z' },
    { id: 'sbl-028', partNumberId: 'pn-025', locationId: 'loc-wh-a1', lotNo: 'LOT-M2611-L1', qty: 2800, receivedAt: '2026-11-12T02:00:00.000Z' },
    { id: 'sbl-029', partNumberId: 'pn-026', locationId: 'loc-wh-a1', lotNo: 'LOT-M2611-FB1', qty: 7500, receivedAt: '2026-11-16T02:00:00.000Z' },
    { id: 'sbl-030', partNumberId: 'pn-027', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-SD1', qty: 3100, receivedAt: '2026-11-18T02:00:00.000Z' },
    { id: 'sbl-031', partNumberId: 'pn-028', locationId: 'loc-wh-a1', lotNo: 'LOT-Y2611-LD1', qty: 6400, receivedAt: '2026-11-20T02:00:00.000Z' },
    { id: 'sbl-032', partNumberId: 'pn-029', locationId: 'loc-wh-msd', lotNo: 'LOT-M2611-CR1', qty: 1900, receivedAt: '2026-11-23T02:00:00.000Z' },
    // pn-030 below minStock (15) -> 9 jars
    { id: 'sbl-033', partNumberId: 'pn-030', locationId: 'loc-wh-msd', lotNo: 'LOT-SP2611-01', qty: 9, receivedAt: '2026-11-24T02:00:00.000Z' },
  ];

  const stockLocks: StockLock[] = [
    {
      id: 'lock-001',
      stockByLocationId: 'sbl-001',
      qty: 1000,
      reason: 'Reservasi inspeksi QA lot Y2610-A',
      refType: 'QA_HOLD',
      lockedAt: '2026-11-28T03:00:00.000Z',
      releasedAt: null,
    },
  ];

  const stockSerials: StockSerial[] = [
    { id: 'ser-001', partNumberId: 'pn-013', serialNo: 'SN-STM32-2611-0001', locationId: 'loc-wh-msd', status: 'IN_STOCK' },
    { id: 'ser-002', partNumberId: 'pn-013', serialNo: 'SN-STM32-2611-0002', locationId: 'loc-smt-01', status: 'USED' },
    { id: 'ser-003', partNumberId: 'pn-020', serialNo: 'SN-OPA-2611-0001', locationId: 'loc-wh-msd', status: 'IN_STOCK' },
  ];

  const incoming: IncomingRecord[] = [
    {
      id: 'inc-001',
      docNo: 'INC-20261125-0001',
      supplierId: 'sup-yageo',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2611-B',
      qty: 20000,
      locationId: 'loc-wh-a1',
      receivedAt: '2026-11-12T04:30:00.000Z',
      createdBy: 'usr-wh',
    },
    {
      id: 'inc-002',
      docNo: 'INC-20261128-0002',
      supplierId: 'sup-ti',
      partNumberId: 'pn-013',
      lotNo: 'LOT-TI2611-M2',
      qty: 100,
      locationId: 'loc-wh-msd',
      serialNos: ['SN-STM32-2611-0001'],
      receivedAt: '2026-11-22T04:00:00.000Z',
      createdBy: 'usr-wh',
    },
  ];

  const productionRequests: ProductionRequest[] = [
    {
      id: 'pr-001',
      prNo: 'PR-20261129-0001',
      modelId: 'mod-ctrl-x1',
      lineId: 'loc-smt-01',
      workOrder: 'WO-2611-101',
      qtyPlan: 100,
      needDate: '2026-12-01',
      status: 'ISSUED',
      createdBy: 'usr-ppic',
      createdAt: '2026-11-29T02:00:00.000Z',
      items: [
        { id: 'pri-001', prId: 'pr-001', partNumberId: 'pn-001', qtyRequest: 1200 },
        { id: 'pri-002', prId: 'pr-001', partNumberId: 'pn-007', qtyRequest: 1400 },
        { id: 'pri-003', prId: 'pr-001', partNumberId: 'pn-015', qtyRequest: 100 },
      ],
    },
    {
      id: 'pr-002',
      prNo: 'PR-20261130-0002',
      modelId: 'mod-pwr-s2',
      lineId: 'loc-smt-02',
      workOrder: 'WO-2611-204',
      qtyPlan: 200,
      needDate: '2026-12-02',
      status: 'KITTING',
      createdBy: 'usr-ppic',
      createdAt: '2026-11-30T01:30:00.000Z',
      items: [
        { id: 'pri-004', prId: 'pr-002', partNumberId: 'pn-001', qtyRequest: 800 },
        { id: 'pri-005', prId: 'pr-002', partNumberId: 'pn-014', qtyRequest: 400 },
        { id: 'pri-006', prId: 'pr-002', partNumberId: 'pn-025', qtyRequest: 400 },
      ],
    },
    {
      id: 'pr-003',
      prNo: 'PR-20261130-0003',
      modelId: 'mod-ctrl-x1',
      lineId: 'loc-smt-01',
      workOrder: 'WO-2612-005',
      qtyPlan: 150,
      needDate: '2026-12-03',
      status: 'SUBMITTED',
      createdBy: 'usr-ppic',
      createdAt: '2026-11-30T03:00:00.000Z',
      items: [
        { id: 'pri-007', prId: 'pr-003', partNumberId: 'pn-001', qtyRequest: 1800 },
        { id: 'pri-008', prId: 'pr-003', partNumberId: 'pn-007', qtyRequest: 2100 },
        { id: 'pri-009', prId: 'pr-003', partNumberId: 'pn-016', qtyRequest: 150 },
      ],
    },
  ];

  const kittings: KittingHeader[] = [
    {
      id: 'kit-001',
      kittingNo: 'KIT-20261129-0001',
      prId: 'pr-001',
      warehouseId: 'loc-wh-a1',
      status: 'ISSUED',
      createdBy: 'usr-wh',
      createdAt: '2026-11-29T04:00:00.000Z',
      items: [
        { id: 'kd-001', kittingId: 'kit-001', partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 1200, uom: 'PCS', fromLocationId: 'loc-wh-a1' },
        { id: 'kd-002', kittingId: 'kit-001', partNumberId: 'pn-007', lotNo: 'LOT-M2609-A', qtyKitted: 1400, uom: 'PCS', fromLocationId: 'loc-wh-a1' },
        { id: 'kd-003', kittingId: 'kit-001', partNumberId: 'pn-015', lotNo: 'LOT-TI2611-L1', qtyKitted: 100, uom: 'PCS', fromLocationId: 'loc-wh-msd' },
      ],
    },
    {
      id: 'kit-002',
      kittingNo: 'KIT-20261130-0002',
      prId: 'pr-002',
      warehouseId: 'loc-wh-a1',
      status: 'KITTED',
      createdBy: 'usr-wh',
      createdAt: '2026-11-30T03:30:00.000Z',
      items: [
        { id: 'kd-004', kittingId: 'kit-002', partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 800, uom: 'PCS', fromLocationId: 'loc-wh-a1' },
        { id: 'kd-005', kittingId: 'kit-002', partNumberId: 'pn-014', lotNo: 'LOT-TI2611-B1', qtyKitted: 400, uom: 'PCS', fromLocationId: 'loc-wh-msd' },
        { id: 'kd-006', kittingId: 'kit-002', partNumberId: 'pn-025', lotNo: 'LOT-M2611-L1', qtyKitted: 400, uom: 'PCS', fromLocationId: 'loc-wh-a1' },
      ],
    },
  ];

  const qrLabels: QrLabel[] = [
    {
      id: 'qr-001',
      kittingId: 'kit-001',
      qrCode: 'KIT-20261129-0001',
      printCount: 1,
      printedAt: '2026-11-29T04:05:00.000Z',
      printedBy: 'usr-wh',
      status: 'USED',
      createdAt: '2026-11-29T04:02:00.000Z',
    },
    {
      id: 'qr-002',
      kittingId: 'kit-002',
      qrCode: 'KIT-20261130-0002',
      printCount: 1,
      printedAt: '2026-11-30T03:35:00.000Z',
      printedBy: 'usr-wh',
      status: 'ACTIVE',
      createdAt: '2026-11-30T03:32:00.000Z',
    },
  ];

  const issues: IssueToLine[] = [
    {
      id: 'iss-001',
      issueNo: 'ISS-20261129-0001',
      kittingId: 'kit-001',
      qrCode: 'KIT-20261129-0001',
      lineId: 'loc-smt-01',
      issuedBy: 'usr-wh',
      issuedAt: '2026-11-29T05:00:00.000Z',
      receivedBy: 'usr-line1',
      receivedAt: '2026-11-29T05:15:00.000Z',
      status: 'RECEIVED',
    },
  ];

  const usages: UsageRecord[] = [
    {
      id: 'usg-001',
      issueId: 'iss-001',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 600,
      machineId: 'mch-1a',
      usedAt: '2026-11-29T08:00:00.000Z',
      createdBy: 'usr-line1',
    },
    {
      id: 'usg-002',
      issueId: 'iss-001',
      partNumberId: 'pn-007',
      lotNo: 'LOT-M2609-A',
      qty: 700,
      machineId: 'mch-1b',
      usedAt: '2026-11-29T09:15:00.000Z',
      createdBy: 'usr-line1',
    },
  ];

  const returns: ReturnRecord[] = [];
  const adjustments: AdjustmentRecord[] = [];

  const stockMovements: StockMovement[] = [
    {
      id: 'mov-001',
      type: 'INCOMING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2611-B',
      qty: 20000,
      toLocationId: 'loc-wh-a1',
      refType: 'INCOMING',
      refId: 'inc-001',
      createdBy: 'usr-wh',
      createdAt: '2026-11-12T04:30:00.000Z',
    },
    {
      id: 'mov-002',
      type: 'KITTING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: -1200,
      fromLocationId: 'loc-wh-a1',
      toLocationId: 'loc-area-kit',
      refType: 'KITTING',
      refId: 'kit-001',
      qrCode: 'KIT-20261129-0001',
      createdBy: 'usr-wh',
      createdAt: '2026-11-29T04:00:00.000Z',
    },
    {
      id: 'mov-003',
      type: 'ISSUE',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 1200,
      fromLocationId: 'loc-area-kit',
      toLocationId: 'loc-smt-01',
      refType: 'ISSUE',
      refId: 'iss-001',
      qrCode: 'KIT-20261129-0001',
      createdBy: 'usr-wh',
      createdAt: '2026-11-29T05:00:00.000Z',
    },
    {
      id: 'mov-004',
      type: 'USAGE',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 600,
      fromLocationId: 'loc-smt-01',
      refType: 'USAGE',
      refId: 'usg-001',
      qrCode: 'KIT-20261129-0001',
      createdBy: 'usr-line1',
      createdAt: '2026-11-29T08:00:00.000Z',
    },
    {
      id: 'mov-005',
      type: 'KITTING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: -800,
      fromLocationId: 'loc-wh-a1',
      toLocationId: 'loc-area-kit',
      refType: 'KITTING',
      refId: 'kit-002',
      qrCode: 'KIT-20261130-0002',
      createdBy: 'usr-wh',
      createdAt: '2026-11-30T03:30:00.000Z',
    },
  ];

  const traceHeaders: TraceHeader[] = [
    {
      id: 'trh-001',
      qrLabelId: 'qr-001',
      qrCode: 'KIT-20261129-0001',
      currentLocationId: 'loc-smt-01',
      currentStatus: 'RECEIVED',
      createdAt: '2026-11-29T04:02:00.000Z',
    },
    {
      id: 'trh-002',
      qrLabelId: 'qr-002',
      qrCode: 'KIT-20261130-0002',
      currentLocationId: 'loc-area-kit',
      currentStatus: 'KITTED',
      createdAt: '2026-11-30T03:32:00.000Z',
    },
  ];

  const traceDetails: TraceDetail[] = [
    {
      id: 'trd-001',
      traceId: 'trh-001',
      event: 'INCOMING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 16200,
      locationId: 'loc-wh-a1',
      userId: 'usr-wh',
      eventAt: '2026-10-05T03:00:00.000Z',
      payload: { docNo: 'INC-20261005-0001' },
    },
    {
      id: 'trd-002',
      traceId: 'trh-001',
      event: 'KITTING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 1200,
      locationId: 'loc-wh-a1',
      userId: 'usr-wh',
      eventAt: '2026-11-29T04:00:00.000Z',
      payload: { kittingNo: 'KIT-20261129-0001' },
    },
    {
      id: 'trd-003',
      traceId: 'trh-001',
      event: 'ISSUE',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 1200,
      locationId: 'loc-smt-01',
      userId: 'usr-wh',
      eventAt: '2026-11-29T05:00:00.000Z',
      payload: { issueNo: 'ISS-20261129-0001' },
    },
    {
      id: 'trd-004',
      traceId: 'trh-001',
      event: 'LINE',
      locationId: 'loc-smt-01',
      userId: 'usr-line1',
      eventAt: '2026-11-29T05:15:00.000Z',
      payload: { action: 'Konfirmasi Terima di Line SMT-01' },
    },
    {
      id: 'trd-005',
      traceId: 'trh-001',
      event: 'MACHINE',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 600,
      locationId: 'loc-smt-01',
      machineId: 'mch-1a',
      userId: 'usr-line1',
      eventAt: '2026-11-29T08:00:00.000Z',
      payload: { machineCode: 'MOUNTER-1A' },
    },
    {
      id: 'trd-006',
      traceId: 'trh-002',
      event: 'KITTING',
      partNumberId: 'pn-001',
      lotNo: 'LOT-Y2610-A',
      qty: 800,
      locationId: 'loc-wh-a1',
      userId: 'usr-wh',
      eventAt: '2026-11-30T03:30:00.000Z',
      payload: { kittingNo: 'KIT-20261130-0002' },
    },
  ];

  const alerts: AlertRecord[] = [
    {
      id: 'alrt-001',
      type: 'LOW_STOCK',
      partNumberId: 'pn-013',
      message: 'Stok STM32F405RGT6 (280 PCS) di bawah minimum stok (400 PCS).',
      severity: 'CRITICAL',
      isResolved: false,
      createdAt: '2026-11-30T01:00:00.000Z',
    },
    {
      id: 'alrt-002',
      type: 'LOW_STOCK',
      partNumberId: 'pn-021',
      message: 'Stok CX90B-16P (320 PCS) di bawah minimum stok (600 PCS).',
      severity: 'WARNING',
      isResolved: false,
      createdAt: '2026-11-30T01:10:00.000Z',
    },
    {
      id: 'alrt-003',
      type: 'LOW_STOCK',
      partNumberId: 'pn-030',
      message: 'Stok SAC305-T4-500G (9 JAR) di bawah minimum stok (15 JAR).',
      severity: 'WARNING',
      isResolved: false,
      createdAt: '2026-11-30T01:15:00.000Z',
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 'ntf-001',
      userId: 'usr-ppic',
      alertId: 'alrt-001',
      title: 'Stok Minimum Terlampaui: STM32F405RGT6',
      body: 'Stok on-hand 280 PCS < min_stock 400 PCS. Segera jadwalkan incoming.',
      isRead: false,
      createdAt: '2026-11-30T01:00:00.000Z',
    },
    {
      id: 'ntf-002',
      userId: 'usr-wh',
      alertId: 'alrt-002',
      title: 'Stok Minimum Terlampaui: CX90B-16P',
      body: 'Stok on-hand 320 PCS < min_stock 600 PCS.',
      isRead: false,
      createdAt: '2026-11-30T01:10:00.000Z',
    },
    {
      id: 'ntf-003',
      userId: 'usr-admin',
      alertId: 'alrt-001',
      title: 'Stok Minimum Terlampaui: STM32F405RGT6',
      body: 'Stok on-hand 280 PCS < min_stock 400 PCS.',
      isRead: false,
      createdAt: '2026-11-30T01:00:00.000Z',
    },
  ];

  const auditTrails: AuditTrail[] = [
    {
      id: 1,
      userId: 'usr-ppic',
      username: 'ppic',
      action: 'CREATE_PR',
      entity: 't_pr',
      entityId: 'pr-003',
      after: { prNo: 'PR-20261130-0003', status: 'SUBMITTED' },
      at: '2026-11-30T03:00:00.000Z',
    },
    {
      id: 2,
      userId: 'usr-wh',
      username: 'warehouse',
      action: 'FINALIZE_KITTING',
      entity: 't_kitting_header',
      entityId: 'kit-002',
      before: { status: 'DRAFT' },
      after: { status: 'KITTED', kittingNo: 'KIT-20261130-0002' },
      at: '2026-11-30T03:30:00.000Z',
    },
    {
      id: 3,
      userId: 'usr-wh',
      username: 'warehouse',
      action: 'GENERATE_QR',
      entity: 't_qr_label',
      entityId: 'qr-002',
      after: { qrCode: 'KIT-20261130-0002', status: 'ACTIVE' },
      at: '2026-11-30T03:32:00.000Z',
    },
  ];

  return {
    roles,
    users,
    categories,
    suppliers,
    materials,
    partNumbers,
    locations,
    machines,
    models,
    boms,
    stockByLocation,
    stockLocks,
    stockSerials,
    incoming,
    productionRequests,
    kittings,
    qrLabels,
    issues,
    stockMovements,
    usages,
    returns,
    adjustments,
    traceHeaders,
    traceDetails,
    alerts,
    notifications,
    auditTrails,
    sequences: {
      qr: 2,
      pr: 3,
      kit: 2,
      iss: 1,
      inc: 2,
      audit: 3,
    },
  };
}
