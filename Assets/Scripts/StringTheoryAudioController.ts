import { LOG_TAG } from "./StringTheorySceneContracts";

@component
export class StringTheoryAudioController extends BaseScriptComponent {
  @input chimeTrack!: AudioTrackAsset;
  @input hookClickTrack!: AudioTrackAsset;
  @input tapTrack!: AudioTrackAsset;
  @input("float") chimeVolume: number = 0.6;
  @input("float") hookClickVolume: number = 0.5;
  @input("float") tapVolume: number = 0.4;

  private chime: AudioComponent | null = null;
  private hookClick: AudioComponent | null = null;
  private tap: AudioComponent | null = null;

  onAwake(): void {
    this.chime = this.makeAudio("Audio_Chime", this.chimeTrack, this.chimeVolume);
    this.hookClick = this.makeAudio("Audio_HookClick", this.hookClickTrack, this.hookClickVolume);
    this.tap = this.makeAudio("Audio_Tap", this.tapTrack, this.tapVolume);
  }

  private makeAudio(name: string, track: AudioTrackAsset | null, volume: number): AudioComponent | null {
    if (!track) {
      print(LOG_TAG + " AudioController: missing track for " + name);
      return null;
    }
    const obj = global.scene.createSceneObject(name);
    obj.setParent(this.sceneObject);
    const ac = obj.createComponent("Component.AudioComponent") as AudioComponent;
    ac.audioTrack = track;
    ac.playbackMode = Audio.PlaybackMode.LowLatency;
    ac.volume = volume;
    return ac;
  }

  private fire(ac: AudioComponent | null, volume: number): void {
    if (!ac) return;
    ac.volume = volume;
    ac.play(1);
  }

  playChime(): void {
    this.fire(this.chime, this.chimeVolume);
  }

  playHookClick(): void {
    this.fire(this.hookClick, this.hookClickVolume);
  }

  playTap(): void {
    this.fire(this.tap, this.tapVolume);
  }
}
