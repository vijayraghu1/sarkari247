export type PageObject = {
  index: number;
  kind: 'text' | 'image' | 'shape';
  text: string;
  size: number;
  color: string;
  font: string;
  originalFont?: string;
  baseline?: { x: number; y: number };
  x: number;
  y: number;
  w: number;
  h: number;
};
export type ObjectChange = {
  flow?: import('./pdf-paragraph').ParagraphFlow;
  scripts?: (import('./pdf-script').ScriptLine | null)[];
  action: 'update' | 'remove' | 'addText' | 'addImage';
  index: number;
  text: string;
  font: string;
  size: number;
  color: string;
  dx: number;
  dy: number;
  scale: number;
  angle: number;
  image?: File;
  origin?: { x: number; y: number };
};
export type ObjectTask = {
  source: File;
  index: number;
  turn: number;
  edit?: ObjectChange;
  batch?: ObjectChange[];
};
export type ObjectResult = { file: File; objects: PageObject[] };
