import {
  ACESFilmicToneMapping,
  DirectionalLight,
  MathUtils,
  Mesh,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CAMERA_TARGET, FIELD_OF_VIEW, VIEW_ANGLE, fitDistance } from './layout';

const LOWEST_ANGLE = MathUtils.degToRad(78);
const TURN_DURATION = 900;

interface Tween {
  readonly start: number;
  readonly duration: number;
  readonly step: (progress: number) => void;
}

/** Camera, light and drawing. Only draws when something has changed. */
export class Viewport {
  readonly element = document.createElement('div');
  readonly scene = new Scene();
  // Throws if the browser does not support WebGL.
  readonly #renderer = new WebGLRenderer({ antialias: true, alpha: true });
  readonly #camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
  readonly #controls = new OrbitControls(this.#camera, this.#renderer.domElement);
  readonly #raycaster = new Raycaster();
  readonly #tweens = new Map<object, Tween>();
  readonly #reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  #flipped = false;
  #fit = 0;
  #scheduled = false;

  constructor() {
    this.element.className = 'scene';
    this.element.append(this.#renderer.domElement);
    this.#renderer.toneMapping = ACESFilmicToneMapping;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#camera.position.setFromSphericalCoords(20, VIEW_ANGLE, 0).add(CAMERA_TARGET);
    this.#controls.target.copy(CAMERA_TARGET);
    this.#addLight();

    this.#controls.enablePan = false;
    this.#controls.enableDamping = true;
    this.#controls.maxPolarAngle = LOWEST_ANGLE;
    this.#controls.addEventListener('change', () => {
      this.invalidate();
    });
    this.#controls.addEventListener('start', () => {
      this.#tweens.delete(this.#camera);
    });
    new ResizeObserver(() => {
      this.#resize();
    }).observe(this.element);
  }

  get anisotropy(): number {
    return this.#renderer.capabilities.getMaxAnisotropy();
  }

  /** Locks the camera while a piece is being dragged. */
  set orbiting(enabled: boolean) {
    this.#controls.enabled = enabled;
  }

  invalidate(): void {
    if (this.#scheduled) return;
    this.#scheduled = true;
    requestAnimationFrame(() => {
      this.#draw();
    });
  }

  /** Replaces a running animation of the same object. */
  animate(target: object, duration: number, step: (progress: number) => void): void {
    this.#tweens.set(target, {
      start: performance.now(),
      duration: this.#reducedMotion.matches ? 0 : duration,
      step,
    });
    this.invalidate();
  }

  stopAnimation(target: object): void {
    this.#tweens.delete(target);
  }

  turnTo(flipped: boolean): void {
    if (flipped === this.#flipped) return;
    this.#flipped = flipped;
    this.resetCamera();
  }

  resetCamera(): void {
    const from = new Spherical().setFromVector3(this.#camera.position.clone().sub(CAMERA_TARGET));
    const goal = this.#flipped ? Math.PI : 0;
    const turn = MathUtils.euclideanModulo(goal - from.theta + Math.PI, Math.PI * 2) - Math.PI;
    const zoom = this.#fit > 0 ? from.radius / this.#fit : 1;
    this.animate(this.#camera, TURN_DURATION, (progress) => {
      const eased = MathUtils.smoothstep(progress, 0, 1);
      const direction = new Vector3().setFromSphericalCoords(
        1,
        MathUtils.lerp(from.phi, VIEW_ANGLE, eased),
        from.theta + turn * eased,
      );
      this.#fit = fitDistance(this.#camera, direction, CAMERA_TARGET);
      this.#camera.position
        .copy(direction)
        .multiplyScalar(this.#fit * MathUtils.lerp(zoom, 1, eased))
        .add(CAMERA_TARGET);
    });
  }

  castRay({ clientX, clientY }: PointerEvent): Raycaster {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const x = ((clientX - left) / width) * 2 - 1;
    const y = 1 - ((clientY - top) / height) * 2;
    this.#raycaster.setFromCamera(new Vector2(x, y), this.#camera);
    return this.#raycaster;
  }

  #addLight(): void {
    const generator = new PMREMGenerator(this.#renderer);
    this.scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    generator.dispose();

    const light = new DirectionalLight('#fff0d8', 2.6);
    light.position.set(-5, 10, 3);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 3;
    light.shadow.normalBias = 0.02;
    const { camera } = light.shadow;
    camera.left = camera.bottom = -7;
    camera.right = camera.top = 7;
    camera.far = 25;

    const ground = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.35 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.36;
    ground.receiveShadow = true;
    this.scene.add(light, ground);
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.element;
    if (width === 0 || height === 0) return;
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.setSize(width, height);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();

    const offset = this.#camera.position.clone().sub(CAMERA_TARGET);
    const zoom = this.#fit > 0 ? offset.length() / this.#fit : 1;
    this.#fit = fitDistance(this.#camera, offset, CAMERA_TARGET);
    this.#camera.position.copy(offset.setLength(this.#fit * zoom)).add(CAMERA_TARGET);
    this.#controls.minDistance = this.#fit * 0.45;
    this.#controls.maxDistance = this.#fit * 1.6;
    this.invalidate();
  }

  #draw(): void {
    this.#scheduled = false;
    const now = performance.now();
    for (const [target, { start, duration, step }] of this.#tweens) {
      const progress = duration === 0 ? 1 : MathUtils.clamp((now - start) / duration, 0, 1);
      if (progress === 1) this.#tweens.delete(target);
      step(progress);
    }
    // Reports a change, and thereby requests another frame, while still moving.
    this.#controls.update();
    this.#renderer.render(this.scene, this.#camera);
    if (this.#tweens.size > 0) this.invalidate();
  }
}
