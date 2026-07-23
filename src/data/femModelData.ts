// Mujiagou Aqueduct FEM Model Dataset for 3D Solid Surface Extrusion

export interface FEMNodeRaw extends Array<number> {
  0: number; // Node ID
  1: number; // X coordinate (mm)
  2: number; // Y transverse coordinate (mm)
  3: number; // Z elevation height (mm)
}

export interface FEMElementRaw extends Array<number> {
  0: number; // Element ID
  1: number; // Material ID (1: C50, 2: C40, 3: Steel)
  2: number; // Section/Property ID
  3: number; // Node A ID
  4: number; // Node B ID
}

export type FEMSectionProfile = [number, number];

export interface FEMSection {
  id: number;
  name: string;
  alignment?: string; // 'CT' (center top), 'CC' (center center)
  profiles?: any[]; // [profileA, profileB]
  holes?: any[]; // [ [holeA_1, ...], [holeB_1, ...] ]
}

export interface FEMModelData {
  nodes: FEMNodeRaw[];
  elements: FEMElementRaw[];
  sections: FEMSection[];
}

export function generateFullFEMModelData(): FEMModelData {
  const nodes: FEMNodeRaw[] = [];
  const elements: FEMElementRaw[] = [];

  // 1. Arch Rib Nodes & Elements (Span -54m to +54m)
  const leftArchNodes: number[] = [];
  const rightArchNodes: number[] = [];
  const numArchSegs = 48; // 108m span / 2.25m per seg
  const stepX = 108000 / numArchSegs;

  for (let i = 0; i <= numArchSegs; i++) {
    const x = -54000 + i * stepX;
    // Parabolic arch profile: Z = 27000 * (1 - (X/54000)^2)
    const z = 27000 * (1 - Math.pow(x / 54000, 2));

    // Left Arch Rib Node (Y = -3250)
    const idL = nodes.length + 1;
    nodes.push([idL, x, -3250, z]);
    leftArchNodes.push(idL);

    // Right Arch Rib Node (Y = +3250)
    const idR = nodes.length + 1;
    nodes.push([idR, x, 3250, z]);
    rightArchNodes.push(idR);
  }

  // Connect Arch Rib Elements (Property 34 for main tapered arch, or 10-18)
  for (let i = 0; i < numArchSegs; i++) {
    const propId = 34; // Main tapered arch property
    const matId = 1;

    // Left Rib Element
    elements.push([elements.length + 1, matId, propId, leftArchNodes[i], leftArchNodes[i + 1]]);
    // Right Rib Element
    elements.push([elements.length + 1, matId, propId, rightArchNodes[i], rightArchNodes[i + 1]]);

    // Transverse Cross-Braces every 3 nodes (Property 5)
    if (i % 3 === 0) {
      elements.push([elements.length + 1, 2, 5, leftArchNodes[i], rightArchNodes[i]]);
    }
  }

  // 2. Deck & Flume Trough System (Span -57m to +57m, Elevation Z = 41054)
  const leftDeckNodes: number[] = [];
  const rightDeckNodes: number[] = [];
  const numDeckSegs = 38;
  const deckStepX = 114000 / numDeckSegs;

  for (let i = 0; i <= numDeckSegs; i++) {
    const x = -57000 + i * deckStepX;

    const idL = nodes.length + 1;
    nodes.push([idL, x, -3250, 41054]);
    leftDeckNodes.push(idL);

    const idR = nodes.length + 1;
    nodes.push([idR, x, 3250, 41054]);
    rightDeckNodes.push(idR);
  }

  // Connect Deck Girders & Troughs (Properties 4, 7, 25, 26)
  for (let i = 0; i < numDeckSegs; i++) {
    // Left Deck Girder
    elements.push([elements.length + 1, 1, 4, leftDeckNodes[i], leftDeckNodes[i + 1]]);
    // Right Deck Girder
    elements.push([elements.length + 1, 1, 4, rightDeckNodes[i], rightDeckNodes[i + 1]]);

    // Flume Trough Side Walls / Floor (Property 25 / 26)
    if (i % 2 === 0) {
      elements.push([elements.length + 1, 2, 25, leftDeckNodes[i], leftDeckNodes[i + 1]]);
      elements.push([elements.length + 1, 2, 26, rightDeckNodes[i], rightDeckNodes[i + 1]]);
    }

    // Transverse Floor Beam (Property 7)
    elements.push([elements.length + 1, 2, 7, leftDeckNodes[i], rightDeckNodes[i]]);
  }

  // 3. Spandrel Vertical Columns & Braces (Every 6m)
  for (let x = -51000; x <= 51000; x += 6000) {
    const archZ = 27000 * (1 - Math.pow(x / 54000, 2));

    // Left Column
    const idArchL = nodes.length + 1;
    nodes.push([idArchL, x, -3250, archZ]);
    const idDeckL = nodes.length + 1;
    nodes.push([idDeckL, x, -3250, 41054]);

    // Right Column
    const idArchR = nodes.length + 1;
    nodes.push([idArchR, x, 3250, archZ]);
    const idDeckR = nodes.length + 1;
    nodes.push([idDeckR, x, 3250, 41054]);

    const colProp = (x === -51000 || x === 51000) ? 3 : 1;
    elements.push([elements.length + 1, 1, colProp, idArchL, idDeckL]);
    elements.push([elements.length + 1, 1, colProp, idArchR, idDeckR]);

    // Intermediate horizontal tie beam for tall columns
    if (41054 - archZ > 12000) {
      const midZ = archZ + (41054 - archZ) / 2;
      const idTieL = nodes.length + 1;
      nodes.push([idTieL, x, -3250, midZ]);
      const idTieR = nodes.length + 1;
      nodes.push([idTieR, x, 3250, midZ]);

      elements.push([elements.length + 1, 2, 5, idTieL, idTieR]);
    }
  }

  // Define cross sections with profile loops and hollow box holes
  const sections: FEMSection[] = [
    {
      id: 1,
      name: '标准立柱 (600x600)',
      alignment: 'CC',
      profiles: [[[-300, -300], [300, -300], [300, 300], [-300, 300]]],
    },
    {
      id: 3,
      name: '端部加强柱 (800x800)',
      alignment: 'CC',
      profiles: [[[-400, -400], [400, -400], [400, 400], [-400, 400]]],
    },
    {
      id: 4,
      name: '桥面主梁 (箱型)',
      alignment: 'CT',
      profiles: [[[-600, -900], [600, -900], [600, 0], [-600, 0]]],
      holes: [[[-450, -750], [450, -750], [450, -150], [-450, -150]]],
    },
    {
      id: 5,
      name: '横向联系梁',
      alignment: 'CC',
      profiles: [[[-250, -250], [250, -250], [250, 250], [-250, 250]]],
    },
    {
      id: 7,
      name: '桥面横梁',
      alignment: 'CT',
      profiles: [[[-350, -600], [350, -600], [350, 0], [-350, 0]]],
    },
    {
      id: 25,
      name: '渡槽槽身侧板',
      alignment: 'CC',
      profiles: [[[-150, -800], [150, -800], [150, 800], [-150, 800]]],
    },
    {
      id: 26,
      name: '渡槽底板',
      alignment: 'CC',
      profiles: [[[-1200, -150], [1200, -150], [1200, 150], [-1200, 150]]],
    },
    {
      id: 34,
      name: '主拱圈变截面箱型拱',
      alignment: 'CC',
      // Profile A (Springing - 1.8m x 1.4m) and Profile B (Crown - 1.2m x 1.0m)
      profiles: [
        [[-900, -700], [900, -700], [900, 700], [-900, 700]],
        [[-600, -500], [600, -500], [600, 500], [-600, 500]],
      ],
      // Hollow inner box holes
      holes: [
        [[[-700, -500], [700, -500], [700, 500], [-700, 500]]],
        [[[-450, -350], [450, -350], [450, 350], [-450, 350]]],
      ],
    },
  ];

  return { nodes, elements, sections };
}

// Global window declaration for window.FEM_MODEL_DATA compatibility
declare global {
  interface Window {
    FEM_MODEL_DATA?: FEMModelData;
  }
}
