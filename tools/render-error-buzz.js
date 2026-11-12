/** Run with the bundled Tone.js loaded in a browser (not a Node audio shim).
 * Returns the original web error synth, without a new waveform approximation.
 * Encode mono PCM16 WAV at 48 kHz with samples multiplied by 4; players compensate
 * by 1/4 at 100% note volume. This retains boost range without native volume >1.
 */
export async function renderErrorBuzz(Tone) {
    return Tone.Offline(()=>{
        const limiter=new Tone.Limiter(-6).toDestination();
        const synth=new Tone.Synth({oscillator:{type:'square'},envelope:{attack:0.005,decay:0.05,sustain:0.7,release:0.06}}).connect(limiter);
        synth.volume.value=-20;
        synth.triggerAttackRelease('A#2',0.11,0);
        synth.triggerAttackRelease('E2',0.22,0.13);
    },0.6,1,48000);
}
