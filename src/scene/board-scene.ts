import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import type { Color, Piece, PieceType, Square } from '../core/types';
import { arrowOutline, diffBoards } from '../ui/stage';
import type { Arrow, ArrowKind, BoardView, Point, Stage, StageEvents } from '../ui/stage';
import { paintBoard } from './board-texture';
import type { SquareColors } from './board-texture';
import { FRAME_HALF, centerOf, squareAtPoint } from './layout';
import { pieceGeometry } from './pieces';
import { Viewport } from './viewport';

const DRAG_THRESHOLD = 5;
const DRAG_HEIGHT = 0.35;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

const TILE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const DOT = new CircleGeometry(0.15, 32).rotateX(-Math.PI / 2);
const RING = new RingGeometry(0.4, 0.47, 48).rotateX(-Math.PI / 2);

/** Distance from the center of a square within which a click hits its mark. */
const MARK_REACH = 0.2;

/** @param depthTest Without it the mark stays visible behind pieces. */
const mark = (color: string, opacity: number, depthTest = true): MeshBasicMaterial =>
  new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, depthTest });

const MARKS = {
  last: mark('#f0c63c', 0.38),
  selected: mark('#4fc06d', 0.55),
  hint: mark('#3d9bff', 0.55),
  check: mark('#ff3b30', 0.6),
  target: mark('#1f9d4d', 0.75, false),
  cursor: mark('#ffffff', 0.95),
};

/** Visible through the pieces, as most arrows start or end below one. */
const arrowMaterial = (color: string, opacity: number): MeshBasicMaterial =>
  new MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false });

const ARROW_MATERIALS: Readonly<Record<ArrowKind, MeshBasicMaterial>> = {
  best: arrowMaterial('#1f8f4e', 0.8),
  alternative: arrowMaterial('#2f6fd0', 0.6),
  threat: arrowMaterial('#d92d20', 0.8),
};

const PIECE_MATERIALS: Readonly<Record<Color, MeshPhysicalMaterial>> = {
  w: new MeshPhysicalMaterial({ color: '#ead9b8', roughness: 0.38, clearcoat: 0.5 }),
  b: new MeshPhysicalMaterial({ color: '#2b1d18', roughness: 0.32, clearcoat: 0.6 }),
};

interface Press {
  readonly square: Square;
  readonly x: number;
  readonly y: number;
  /** The piece to drag, unless the press only turns the camera. */
  readonly figure: Mesh | null;
  /** Whether moving the pointer turns the camera. */
  readonly orbits: boolean;
  moved: boolean;
}

/** The board in 3D. Needs WebGL, otherwise the constructor throws. */
export class BoardScene implements Stage {
  readonly #events: StageEvents;
  readonly #viewport = new Viewport();
  readonly #canvas = document.createElement('canvas');
  readonly #texture = new CanvasTexture(this.#canvas);
  readonly #geometries = new Map<PieceType, BufferGeometry>();
  readonly #figures = new Map<Square, Mesh>();
  readonly #marks = new Group();
  readonly #arrows: BufferGeometry[] = [];
  #view: BoardView | null = null;
  #cursor: Square | null = null;
  #over: Square | null = null;
  #press: Press | null = null;

  constructor(events: StageEvents, colors: SquareColors) {
    this.#events = events;
    this.#texture.colorSpace = SRGBColorSpace;
    this.#texture.anisotropy = this.#viewport.anisotropy;
    this.setColors(colors);
    this.#addBoard();

    const { element } = this;
    // Has to run before the camera controls, which listen on the canvas inside.
    element.addEventListener('pointerdown', (event) => this.#startPress(event), true);
    element.addEventListener('pointermove', (event) => this.#movePress(event));
    element.addEventListener('pointerup', (event) => this.#endPress(event));
    element.addEventListener('pointercancel', () => this.#cancelPress());
  }

  get element(): HTMLElement {
    return this.#viewport.element;
  }

  setColors(colors: SquareColors): void {
    paintBoard(this.#canvas, colors);
    this.#texture.needsUpdate = true;
    this.#viewport.invalidate();
  }

  /** Marks the square that has the keyboard focus. */
  setCursor(square: Square | null): void {
    this.#cursor = square;
    if (this.#view) this.#renderMarks(this.#view);
  }

  resetCamera(): void {
    this.#viewport.resetCamera();
  }

  render(view: BoardView): void {
    this.#moveFigures(view);
    this.#view = view;
    this.#viewport.turnTo(view.flipped);
    this.#renderMarks(view);
  }

  #addBoard(): void {
    const size = FRAME_HALF * 2;
    const top = new Mesh(
      new PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new MeshPhysicalMaterial({ map: this.#texture, roughness: 0.42, clearcoat: 0.35 }),
    );
    const body = new Mesh(
      new BoxGeometry(size, 0.34, size).translate(0, -0.175, 0),
      new MeshStandardMaterial({ color: '#2a1a11', roughness: 0.5 }),
    );
    top.receiveShadow = true;
    body.castShadow = true;
    this.#viewport.scene.add(top, body, this.#marks);
  }

  #createFigure({ color, type }: Piece, square: Square): Mesh {
    let geometry = this.#geometries.get(type);
    if (!geometry) {
      geometry = pieceGeometry(type);
      this.#geometries.set(type, geometry);
    }
    const figure = new Mesh(geometry, PIECE_MATERIALS[color]);
    figure.name = type;
    figure.castShadow = true;
    figure.receiveShadow = true;
    figure.position.copy(centerOf(square));
    if (color === 'b') figure.rotation.y = Math.PI;
    return figure;
  }

  #moveFigures({ position: { board } }: BoardView): void {
    const before = this.#view?.position.board;
    const { moved, removed, added } = diffBoards(before ?? [], board);
    const travelling = moved.map(({ from, to }) => ({ to, figure: this.#figures.get(from) }));
    for (const square of removed) {
      const figure = this.#figures.get(square);
      if (figure) this.#vanish(figure);
    }
    for (const square of [...removed, ...moved.map(({ from }) => from)]) {
      this.#figures.delete(square);
    }
    for (const { to, figure } of travelling) {
      if (!figure) continue;
      this.#figures.set(to, figure);
      this.#travel(figure, to);
    }
    for (const square of added) {
      const piece = board[square];
      if (!piece) continue;
      const figure = this.#createFigure(piece, square);
      this.#figures.set(square, figure);
      this.#viewport.scene.add(figure);
      if (before) {
        this.#viewport.animate(figure, 300, (progress) => {
          figure.scale.setScalar(Math.max(0.01, progress));
        });
      }
    }
  }

  #travel(figure: Mesh, to: Square): void {
    const start = figure.position.clone();
    const goal = centerOf(to);
    const distance = start.distanceTo(goal);
    const height = (figure.name === 'n' ? 1.1 : 0.16) * Math.min(1, distance);
    figure.scale.setScalar(1);
    this.#viewport.animate(figure, 220 + distance * 50, (progress) => {
      const eased = MathUtils.smoothstep(progress, 0, 1);
      figure.position.lerpVectors(start, goal, eased);
      figure.position.y += Math.sin(Math.PI * eased) * height;
    });
  }

  #vanish(figure: Mesh): void {
    this.#viewport.animate(figure, 320, (progress) => {
      // Waits until the capturing piece has almost arrived.
      figure.scale.setScalar(Math.max(0.01, 1 - MathUtils.smoothstep(progress, 0.4, 1)));
      if (progress === 1) this.#viewport.scene.remove(figure);
    });
  }

  #addArrow({ from, to, kind }: Arrow): void {
    // The shape is drawn upright and then laid down, which turns y into -z.
    const upright = (square: Square): Point => {
      const { x, z } = centerOf(square);
      return { x, y: -z };
    };
    const outline = arrowOutline(upright(from), upright(to), kind);
    const shape = new Shape(outline.map(({ x, y }) => new Vector2(x, y)));
    const geometry = new ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const mesh = new Mesh(geometry, ARROW_MATERIALS[kind]);
    mesh.position.y = 0.05;
    mesh.renderOrder = 1;
    this.#marks.add(mesh);
    this.#arrows.push(geometry);
  }

  #renderMarks({ position, selected, targets, lastMove, check, hint, arrows }: BoardView): void {
    this.#marks.clear();
    for (const geometry of this.#arrows.splice(0)) geometry.dispose();
    let layer = 1;
    const add = (
      square: Square | null | undefined,
      material: MeshBasicMaterial,
      geometry: BufferGeometry = TILE,
    ): void => {
      if (square === null || square === undefined) return;
      const mesh = new Mesh(geometry, material);
      mesh.position.copy(centerOf(square));
      // Tiny steps in height keep overlapping marks from flickering.
      mesh.position.y = 0.002 * layer;
      layer += 1;
      this.#marks.add(mesh);
    };

    add(lastMove?.from, MARKS.last);
    add(lastMove?.to, MARKS.last);
    add(check, MARKS.check);
    add(hint?.from, MARKS.hint);
    add(hint?.to, MARKS.hint);
    add(selected, MARKS.selected);
    add(this.#over, MARKS.selected);
    for (const square of targets) add(square, MARKS.target, position.board[square] ? RING : DOT);
    add(this.#cursor, MARKS.cursor, RING);
    for (const arrow of arrows) this.#addArrow(arrow);
    this.#viewport.invalidate();
  }

  /** Whether a click on the square selects a piece or plays a move. */
  #isUsable(square: Square): boolean {
    const view = this.#view;
    return view !== null && (view.movable.has(square) || view.targets.has(square));
  }

  #groundAt(event: PointerEvent): Vector3 | null {
    return this.#viewport.castRay(event).ray.intersectPlane(GROUND, new Vector3());
  }

  /** Square of the piece under the pointer. A dragged piece does not count. */
  #figureAt(event: PointerEvent, dragged: Mesh | null = null): Square | null {
    const figures = [...this.#figures].filter(([, figure]) => figure !== dragged);
    const [hit] = this.#viewport
      .castRay(event)
      .intersectObjects(figures.map(([, figure]) => figure));
    return figures.find(([, figure]) => figure === hit?.object)?.[0] ?? null;
  }

  /** The square a player means. Pieces cover the squares behind them, but not their marks. */
  #squareAt(event: PointerEvent): Square | null {
    const figure = this.#figureAt(event);
    if (figure !== null && this.#view?.targets.has(figure)) return figure;

    const point = this.#groundAt(event);
    const ground = point && squareAtPoint(point);
    if (point && ground !== null && this.#view?.targets.has(ground)) {
      const onMark = point.distanceTo(centerOf(ground)) < MARK_REACH;
      if (onMark || figure === null || !this.#view.movable.has(figure)) return ground;
    }
    return figure ?? ground;
  }

  /** Where a dragged piece would land. Pointing at a piece means capturing it. */
  #dropTarget(event: PointerEvent, dragged: Mesh): Square | null {
    const figure = this.#figureAt(event, dragged);
    if (figure !== null && this.#view?.targets.has(figure)) return figure;
    const point = this.#groundAt(event);
    return point && squareAtPoint(point);
  }

  /** Highlights the square on which a dragged piece would land. */
  #setOver(square: Square | null): void {
    if (square === this.#over) return;
    this.#over = square;
    if (this.#view) this.#renderMarks(this.#view);
  }

  #startPress(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    this.#viewport.orbiting = true;
    const square = this.#squareAt(event);
    if (square === null) return;
    const figure = this.#view?.movable.has(square) ? (this.#figures.get(square) ?? null) : null;
    // Only empty squares turn the camera. Pulling at a piece must never do so.
    const orbits = this.#figureAt(event) === null && !this.#isUsable(square);
    this.#press = { square, x: event.clientX, y: event.clientY, figure, orbits, moved: false };
    this.#viewport.orbiting = orbits;
    // Otherwise a release outside the board would go unnoticed.
    if (!orbits) this.element.setPointerCapture(event.pointerId);
  }

  #movePress(event: PointerEvent): void {
    if (!event.isPrimary) return;
    if (this.#press && event.buttons === 0) this.#cancelPress();
    const press = this.#press;
    if (!press) {
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
      const square = this.#squareAt(event);
      this.element.style.cursor = square !== null && this.#isUsable(square) ? 'pointer' : '';
      return;
    }

    if (!press.moved) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD) return;
      press.moved = true;
      if (press.figure) {
        this.#viewport.stopAnimation(press.figure);
        this.#events.grab(press.square);
      }
    }
    const { figure } = press;
    const point = this.#groundAt(event);
    if (!figure || !point) return;
    figure.position.set(
      MathUtils.clamp(point.x, -FRAME_HALF, FRAME_HALF),
      DRAG_HEIGHT,
      MathUtils.clamp(point.z, -FRAME_HALF, FRAME_HALF),
    );
    const target = this.#dropTarget(event, figure);
    this.#setOver(target !== null && this.#view?.targets.has(target) ? target : null);
    this.#viewport.invalidate();
  }

  #endPress(event: PointerEvent): void {
    const press = this.#press;
    if (!press || !event.isPrimary) return;
    const { figure, moved, orbits, square } = press;
    if (figure && moved) {
      const target = this.#dropTarget(event, figure);
      this.#cancelPress();
      if (target !== null) this.#events.drop(square, target);
      return;
    }
    // A slightly shaky click still counts as long as it ends on the same square.
    const steady = !moved || (!orbits && this.#squareAt(event) === square);
    this.#cancelPress();
    if (steady) this.#events.pick(square);
  }

  /** Puts a dragged piece back. A legal drop redirects it right afterwards. */
  #cancelPress(): void {
    const press = this.#press;
    this.#press = null;
    this.#setOver(null);
    this.#viewport.orbiting = true;
    if (press?.moved && press.figure && this.#figures.get(press.square) === press.figure) {
      this.#travel(press.figure, press.square);
    }
  }
}
