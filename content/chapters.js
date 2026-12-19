// Static chapter content. Rebuild index.html with npm run build after editing.
const m = String.raw;
export const parts = [
  ["part1-foundations", "I. Understand the measurement", 0, 3],
  ["motion-physics", "II. Connect motion to CSI", 3, 6],
  ["processing", "III. Build a sensing pipeline", 6, 9],
  ["part2-vitals", "IV. Implement and evaluate", 9, 12],
  ["applications", "V. Extend the ideas", 12, 14],
];
export const chapters = [
  {
    id: "sensing",
    title: "What does wireless sensing measure?",
    question: "Can a radio notice someone without a wearable?",
    body: `<p>A receiver observes how radio waves arrive after travelling through a room. People change these propagation paths when they move. A sensing system looks for those changes; it does not directly measure identity, breathing or health.</p><p>Separate four questions. <strong>Detection</strong> asks whether something changed. <strong>Estimation</strong> asks how fast it repeats. <strong>Classification</strong> assigns an activity label. <strong>Localization</strong> estimates position. Each requires different evidence.</p><div class="flow" aria-label="Sensing pipeline"><span>Movement</span><b>→</b><span>Path changes</span><b>→</b><span>CSI</span><b>→</b><span>Features</span><b>→</b><span>Estimate + quality</span></div>`,
    example:
      "A fan and a breathing person can both produce periodic CSI. Detecting periodicity is the beginning of an inference, not proof of its cause.",
    math: "<p>Keep the physical event, measured channel and inferred quantity separate. No equations are needed yet.</p>",
    limit:
      "Device-free describes the person being sensed. The system still needs radio equipment, suitable traffic and access to CSI.",
    quiz: "Can a periodic signal alone establish that a person is breathing? What additional observation would help?",
    answer:
      "No. A synchronized respiration belt and empty-room controls help test that interpretation.",
  },
  {
    id: "iq",
    title: "Waves, complex numbers and I/Q",
    question: "What do amplitude and phase mean?",
    lab: "iq",
    body: `<p>Represent a subcarrier measurement as an arrow. Its length is <strong>amplitude</strong>; its angle is <strong>phase</strong>. The horizontal coordinate is I (in-phase, the real part), and the vertical coordinate is Q (quadrature, the imaginary part).</p><p>A complex number stores both coordinates. Adding waves means adding arrows. Phase can wrap from +π to −π without a sudden physical movement.</p>`,
    example:
      "For a unit arrow at 90°, I = 0 and Q = 1. At 180°, I = −1 and Q = 0. Predict the coordinates before selecting each preset.",
    math: m`<p>Here $j^2=-1$, $A$ is amplitude in the chosen scale, and $\theta$ is phase in radians:</p>$$H=I+jQ=Ae^{j\theta},\quad I=A\cos\theta,\quad Q=A\sin\theta$$ $$A=\sqrt{I^2+Q^2},\quad\theta=\operatorname{atan2}(Q,I)$$<p>One full turn is $2\pi$ radians or 360°. Use <code>atan2</code> to preserve the quadrant. Unwrapping assumes sufficiently small changes between neighboring observations; it cannot reconstruct arbitrary missing information.</p>`,
    limit:
      "Measured phase from unsynchronized radios includes hardware offsets. It is not automatically a physical distance.",
    quiz: "What are I and Q at 0°? Why is atan(Q/I) insufficient?",
    answer:
      "I = 1 and Q = 0 for a unit arrow. A single-argument arctangent loses the quadrant and divides by zero when I is zero.",
  },
  {
    id: "ch1-ofdm",
    title: "OFDM, subcarriers and CSI",
    question: "Why use CSI instead of one RSSI value?",
    lab: "ofdm",
    body: `<p>OFDM uses many narrow frequency tones. Known training symbols let the receiver estimate how the channel changes each tone. CSI preserves amplitude and phase across tones. RSSI summarizes received power and can hide changes that cancel when aggregated.</p><p>For 802.11n HT20, tone spacing is 312.5 kHz. There are 56 occupied non-DC tones from −28 to +28. The later ESP32 pipeline selects 28 even-indexed tones; that is a processing choice, not the total number of HT20 tones.</p>`,
    example:
      "At a 120 ns reflection delay, sweep displacement from 0 to 15 mm. The simulated average power barely changes, while individual tone measurements change. This scalar is relative power in dB, not calibrated RSSI in dBm.",
    math: m`<p>$X_k$ is a known nonzero training symbol. Division preserves additive receiver noise:</p>$$Y_k=H_kX_k+N_k,\quad\hat H_k=Y_k/X_k=H_k+N_k/X_k$$ $$\hat H_k=|\hat H_k|e^{j\arg\hat H_k},\qquad f_k=f_0+k\Delta f$$<p>The approximation $\hat H_k\approx H_k$ requires negligible noise. The lab uses a noiseless two-path channel and a monostatic approximation $\Delta d=2x$ for its displacement control.</p>`,
    limit:
      "The reflected-path phase-change readout is not the phase change of the summed channel. Quantization, signal strength and training configuration affect real estimates.",
    quiz: "Does power averaging retain phase? Does dividing by a training symbol remove receiver noise?",
    answer:
      "No to both. Power averaging discards phase; training-symbol division also scales the noise term.",
  },
  {
    id: "multipath",
    title: "Multipath and interference",
    question: "How can a tiny movement change the channel?",
    body: `<p>The receiver sums direct and reflected waves. Aligned arrows reinforce; opposing arrows cancel. A moving reflector rotates one contribution and changes the sum even when transmit power stays constant.</p><p>The channel impulse response (CIR) describes delayed paths. The channel frequency response (CFR) describes their combined effect across frequency. CSI samples the CFR. Fine displacement sensitivity is different from resolving separate reflectors.</p>`,
    example:
      "Paths of amplitude 1 and 0.5 give total amplitude 1.5 when aligned and 0.5 when opposed. Relative received power changes from 2.25 to 0.25.",
    math: m`$$h(\tau,t)=\sum_l a_l(t)\delta(\tau-\tau_l(t)),\quad H(f,t)=\sum_l a_l(t)e^{-j2\pi f\tau_l(t)}$$<p>$a_l$ is complex path gain; $\tau_l=d_l/c$ is delay in seconds. For real nonnegative gains $A_s,A_d$, with their relative resting phase absorbed into $\theta_0$:</p>$$H=A_s+A_de^{-j(\theta_0+\Delta\phi)}$$ $$|H|^2=A_s^2+A_d^2+2A_sA_d\cos(\theta_0+\Delta\phi)$$<p>Increasing path length rotates the dynamic contribution clockwise under this convention.</p>`,
    limit:
      "Conventional delay resolution is of order 1/B: 20 MHz gives 50 ns, equivalent to 15 m of total path length or 7.5 m of monostatic range. Super-resolution requires additional assumptions and sufficient data.",
    quiz: "Can strong paths produce a weak summed channel? Is displacement sensitivity the same as path separation?",
    answer:
      "Yes, through destructive interference. No: a small phase change can be measured without resolving the contributing paths.",
  },
  {
    id: "ch2-fresnel",
    title: "Geometry, Doppler and Fresnel sensitivity",
    question: "How does motion change the total reflected path?",
    lab: "fresnel",
    body: `<p>With separate transmitter and receiver positions, the reflected path is TX → target → RX. The same displacement changes that total length differently at different positions and orientations. Doppler is the rate of path-phase change.</p><p>Fresnel ellipses connect positions with equal excess path length. Amplitude and phase have different sensitivity patterns. Either feature can lose its fundamental component; neither is universally reliable.</p><p>The lab places the radios 1.6 m apart and moves a target perpendicular to their midpoint. Every plot comes from one displacement and one complex channel. Dominant harmonics are measured over four complete cycles, among harmonics 1–4, rather than assigned from a position rule.</p>`,
    example:
      "Wavelength is about 12.18 cm at 2.462 GHz. Compare offsets near 16.8 cm and 22.3 cm. Predict which feature will show a stronger fundamental, then inspect both waveforms.",
    math: m`$$d(\mathbf p)=|\mathbf p-\mathbf T|+|\mathbf p-\mathbf R|,\quad\Delta\phi=2\pi\Delta d/\lambda,\quad f_D=-\dot d/\lambda$$ $$f_D=-\frac{2v}{\lambda}\cos\alpha\cos(\beta/2)$$<p>$\alpha$ is velocity angle to the bisector of the radio-to-target unit vectors; $\beta$ is the angle between target-to-radio directions. At 1.2 m/s the maximum Doppler magnitude is near 19.7 Hz; the actual value depends on geometry.</p><p>The lab uses offset $y$, sinusoidal displacement $x(t)$ and:</p>$$d(t)=2\sqrt{0.8^2+[y+x(t)]^2},\quad H(t)=1+0.25e^{-j2\pi[d(t)-1.6]/\lambda}$$ $$\cos(\theta_0+\Delta\phi)\approx\cos\theta_0-\sin\theta_0\Delta\phi-\tfrac12\cos\theta_0\Delta\phi^2$$<p>Near $\theta_0=m\pi$, amplitude's linear term vanishes. Squaring a sinusoid introduces DC and $2f$. The Taylor argument requires small phase excursion; the lab evaluates the full channel.</p>`,
    limit:
      "Real rooms have additional paths and complex reflection gains. Phase also has sensitivity minima. A dominant harmonic in a noiseless model does not guarantee usable sensing in noise.",
    quiz: "Why can walking produce nearly zero Doppler? Can phase have a blind spot?",
    answer:
      "Motion along an equal-path-length contour produces little path change. Yes: phase sensitivity depends on the complete complex sum.",
  },
  {
    id: "ch3-sanitize",
    title: "Hardware errors and calibration",
    question: "Which changes came from the room, and which from the radio?",
    lab: "sanitization",
    body: `<p>Automatic gain control rescales measurements. Carrier-frequency offset contributes common phase rotation. Timing and sampling errors contribute phase slopes across subcarriers. These artifacts can overwhelm subtle motion.</p><p>Packet-wise L2 normalization removes common magnitude scaling. An ordinary least-squares (OLS) line fit removes constant and linear phase components after unwrapping. Both operations also discard physical information in those components.</p><p>The lab compares frequency-dependent motion with common phase motion. It plots raw phase, processed phase and the noise-free motion that survives OLS. Its cleaned-phase error is measured against surviving truth, not against motion deliberately removed by calibration.</p>`,
    example:
      "Use “Common motion loss” with zero noise. The output is quiet but retained motion is zero. Switch to the frequency-dependent profile and observe what survives.",
    math: m`$$\tilde H_k=g(t)H_k\exp\{j[\phi_0(t)+2\pi k\Delta f\,\tau_e(t)+\epsilon_k(t)]\}$$<p>$\tau_e$ includes effective sampling/timing error and packet-detection delay. The sign depends on the timing convention. A delay's carrier-frequency contribution can be absorbed into $\phi_0$, but its subcarrier slope cannot be represented by a constant alone.</p>$$H_k^{\rm norm}=\sqrt K\,\tilde H_k/\|\tilde{\mathbf H}\|_2,\quad\phi_k^{\rm clean}=\phi_k-\hat b-\hat m(k-\bar k)$$ $$\hat m=\frac{\sum_k(k-\bar k)(\phi_k-\bar\phi)}{\sum_k(k-\bar k)^2},\quad\hat b=\bar\phi$$<p>The lab's illustrative phase-motion profile is $0.04\cos(0.2k)\sin(2\pi\,0.25t)$ radians, or $0.04\sin(2\pi\,0.25t)$ for common motion. Retention is the norm of the projected noise-free profile divided by the original profile norm.</p><p>A ratio of simultaneous antenna measurements cancels factors actually shared by both. Independent chain gains, offsets, noise and a near-zero denominator remain concerns. See <a href="https://arxiv.org/html/1907.03994">FarSense</a>.</p>`,
    limit:
      "The lab assumes successful unwrapping and a simple error model. Lower variance alone does not demonstrate recovered motion. Comparing normalized amplitude noise with phase noise numerically does not establish which has better sensing SNR.",
    quiz: "What happens to true phase motion linear in k? Does a shared oscillator cancel every hardware error?",
    answer:
      "OLS removes that motion component. A shared oscillator does not make independent noise or chain-specific gain errors disappear.",
  },
  {
    id: "sampling",
    title: "Sampling and preprocessing",
    question:
      "What happens between receiving packets and filtering a time series?",
    lab: "sampling",
    body: `<p>Record timestamps, sequence numbers, metadata and missing intervals. A nominal packet rate is not a guarantee of uniform, uninterrupted sampling.</p><p>A uniform grid is useful for filters and frequency estimation. Binning and interpolation need explicit gap policies. Deleting a half-second gap and joining its ends changes the apparent timing; the lab preserves that missing interval.</p><p>Suppress frequencies that would alias <strong>before</strong> reducing the sample rate. A short bin average is a weak anti-alias filter. Filtering after decimation cannot unmix an aliased component.</p>`,
    example:
      "An 18 Hz real sinusoid sampled at 20 Hz appears at 2 Hz, with a phase reversal. Compare the aliasing and adequate-sampling presets, then add a packet gap. The source and samples cover two seconds; the separate window control illustrates observation length.",
    math: m`$$f_N=f_s/2,\quad\Delta f_{\rm window}\sim1/T,\quad\Delta r\sim60/T$$<p>Nyquist reasoning assumes uniform sampling and band-limited input. A 22 s record has a spacing scale of 0.0455 Hz or 2.73 cycles/min. A 0.005 Hz search grid interpolates the spectrum; it does not create more information or resolve arbitrary close sources. Window shape and SNR also matter.</p><p>A practical sequence is timestamp checks → outlier policy → anti-alias filtering/resampling → detrending → task-specific filtering. A Hampel filter uses a rolling median and median absolute deviation (MAD); state its window, threshold, startup rules and replacement policy.</p><p>A 31-tap symmetric FIR at 20 Hz delays signals by 15 samples, or 0.75 s. A Hamming-sinc low-pass with nominal cutoff 0.6 Hz has a transition band, not a brick wall. High-pass filtering adds frequency-dependent delay. Display cadence and total estimation latency are different quantities.</p>`,
    limit:
      "The alias readout describes uniform sampling. The gap preset deliberately violates that assumption and performs no rate estimation. Gap filling must not create unwarranted confidence or conceal outages.",
    quiz: "Can post-downsampling filtering undo aliasing? Does a finer spectral grid add observation time?",
    answer:
      "No. Filter before decimation. A finer grid evaluates the same finite-record spectrum at more points.",
  },
  {
    id: "ch5-conditioning",
    title: "Feature quality, selection and combining",
    question: "Which subcarriers should contribute?",
    lab: "selection",
    body: `<p>Tones can respond with opposite polarity. Averaging them can cancel motion, but an exact half-and-half split is only a synthetic example. Score candidates, choose useful ones, align their signs and combine them.</p><p>Variance measures fluctuation, periodicity measures repetition, and spectral concentration measures narrowness. None identifies the source. Compare amplitude and phase with scale-normalized quality measures, not raw noise numbers.</p><p>This lab generates 28 amplitude and 28 phase streams at 20 Hz. Each passes through a second-order 0.13 Hz high-pass and a 31-tap Hamming-sinc low-pass with nominal cutoff 0.6 Hz. Ten seconds of startup are discarded; the next 22 seconds are scored. The top ten features are combined.</p>`,
    example:
      "Compare opposite polarities, noisy phase and an amplitude blind spot. Predict which feature family will dominate. Percentages are shares of squared weights; they sum to 100% when the weight norm is nonzero.",
    math: m`$$S_j=r_j^2\frac{\max_{f\in B}P_{{\rm BP},j}(f)}{\sum_{f\in B}P_{{\rm BP},j}(f)}\min\left(20,\frac{\int_B P_{{\rm HP},j}(f)df}{\int_O P_{{\rm HP},j}(f)df}\right)$$<p>$B=[0.13,0.55]$ Hz and $O=[0.75,4.5]$ Hz. $r_j$ is the maximum overlap-energy-normalized correlation over lags 37–153. The concentration grid has 43 points spaced by 0.01 Hz. Integrals use trapezoidal frequency weights: denser sampling of one band must not arbitrarily inflate its score.</p>$$w_j=\frac{\operatorname{sgn}(\mathbf x_j\cdot\mathbf x_{j^*})\sqrt{S_j}}{\sigma_{{\rm HP},j}+\epsilon},\quad\mathbf w\leftarrow\mathbf w/\|\mathbf w\|_2$$<p>Unselected weights are zero. $j^*$ is the highest-scoring reference. $\sigma_{{\rm HP},j}$ is the standard deviation of the centered high-pass signal. The output combines bandpass features. A family's weight-energy share is $\sum_{j\in\text{family}}w_j^2$.</p><p>This quality-weighted combiner is a heuristic, not proof of statistically optimal maximal-ratio combining under correlated noise.</p>`,
    limit:
      "A clean harmonic or periodic interferer can score well. Switching to the correct feature family is not guaranteed. Band-power ratios are quality heuristics, not calibrated SNR. Plot scales differ; judge amplitude using units and numbers.",
    quiz: "Why align signs? Can a clean 2f harmonic get a high score?",
    answer:
      "Alignment avoids cancellation. Yes: harmonics are periodic too, so frequency estimation needs separate ambiguity handling.",
  },
  {
    id: "ch6-estimation",
    title: "Rate estimation and uncertainty",
    question: "How can we estimate a rate without hiding ambiguity?",
    lab: "rate",
    body: `<p>A spectrum finds strong frequency components. A repetition detector compares a waveform with delayed copies. Their failure modes differ, so checking both is useful. Agreement is not proof of correctness when both follow the same interference.</p><p>The lab uses a unit-amplitude sinusoid plus a phase-shifted second harmonic and seeded Gaussian noise. The harmonic control is amplitude relative to the fundamental; noise is its standard deviation. It uses a 22 s record at 20 Hz, a Hann-windowed Goertzel spectrum and an overlap-normalized YIN variant. A supported half-frequency hypothesis is checked before blending estimates. The agreement and periodicity values are heuristics, not probabilities of accuracy.</p>`,
    example:
      "“Slow harmonic” has truth 9 brpm and a spectral peak near 18; the guard returns near 9. “Noisy ambiguity” can remain near 18 because the evidence fails its thresholds. A failure preset is as important as a successful one.",
    math: m`$$\delta=\operatorname{clip}\left[\frac{P_{k-1}-P_{k+1}}{2(P_{k-1}-2P_k+P_{k+1})},-0.5,0.5\right]$$ $$d(\tau)=\frac1{N-\tau}\sum_{n=0}^{N-\tau-1}[x_n-x_{n+\tau}]^2,\quad d'(\tau)=\frac{d(\tau)}{\tau^{-1}\sum_{j=1}^{\tau}d(j)}$$<p>The averaging by $N-\tau$ and adaptive threshold are project-specific adaptations. The <a href="https://www.ee.columbia.edu/~dpwe/papers/deChevK02-yin.pdf">original YIN paper</a> uses a fixed comparison window. This lab chooses the earliest valley below $\min(0.70,\max(0.45,d'_{\min}+0.15))$ and otherwise uses the minimum. Its periodicity heuristic is $\max(0,1-d')$.</p><p>The guard requires half the peak to be in 0.13–0.55 Hz, YIN confidence ≥0.60, agreement within 2.5 brpm and half-frequency power ≥45% of peak power. Gaussian blending uses the guarded spectrum as anchor, a 3.5 brpm width, and disables YIN below 0.35. The spectral weight is floored at 0.15 and increases with peak contrast against bins more than 0.045 Hz away. The displayed agreement is exp[−0.5((r_s−r_y)/3.8)²], without a minimum floor. This lab has no inter-breath-interval estimator.</p>$$\hat r=\frac{w_s r_s+w_y r_y}{w_s+w_y},\quad w_y=c_y e^{-(r_y-r_s)^2/(2\,3.5^2)}$$<p>Hard peak and guard decisions can still cause jumps. Fusion cannot create a fundamental absent from the observations.</p>`,
    limit:
      "Multiple people, changing rates and too few cycles can make a window ambiguous. Overlapping 22 s windows updated every 0.3 s are not independent observations.",
    quiz: "Does agreement establish correctness? What does the noisy preset demonstrate?",
    answer:
      "Both estimators can follow the same unwanted component. Conditional harmonic correction fails when confidence or spectral evidence is insufficient.",
  },
  {
    id: "ch7-esp32",
    title: "ESP32 acquisition and data formats",
    question: "How do we collect reproducible CSI without blocking the radio?",
    hardware: true,
    body: `<p>The companion architecture uses two ESP32 boards. One sends packets; the other receives CSI, queues records, runs processing and serves a dashboard. Keep the Wi-Fi callback short and move expensive work to worker tasks.</p><p>Record chip, ESP-IDF version, channel, bandwidth, LTF configuration, packet metadata, timestamps and sequence numbers. Validate the format before interpreting bytes. A uint32 microsecond timestamp wraps after about 71.6 minutes; use wrap-aware differences.</p><aside class="note"><strong>Implementation scope:</strong> browser labs are educational models, not firmware emulators. The companion firmware at <a href="https://github.com/hadjei/WIFI_CSI/tree/0081bd1c6f2f1fe3c74578dae6fa46a4c645f95b">commit 0081bd1</a> still applies a 0.34 Hz lower threshold to its harmonic guard and includes an inter-breath-interval override. The browser guard covers the full breathing band. Website changes do not update flashed firmware.</aside>`,
    example:
      "At an average 80 packets/s, four packets fit into a 50 ms bin, but losses and jitter change the count. The companion transmitter alternates 12 and 13 ms delays instead of scheduling fractional FreeRTOS ticks.",
    math: "<p>The following map applies to the stated ESP32 configuration. Validate the callback metadata and payload length before selecting subcarriers.</p>",
    limit:
      "CRC detects accidental corruption; it is not authentication. The 277-byte frame assumes a 256-byte CSI payload. CSI length varies with LTF configuration, STBC, bandwidth and chip family.",
    quiz: "How much data does first_word_invalid invalidate? Does updating a browser lab update hardware?",
    answer:
      "The first four returned bytes, representing two complex pairs. Hardware changes require separate firmware implementation, building and flashing.",
  },
  {
    id: "respiration",
    title: "A complete respiration experiment",
    question: "How do the pieces become a testable measurement?",
    lab: "tracking",
    body: `<p>Start with one seated person, stable TX/RX placement and a synchronized respiration reference. Record an empty-room baseline and deliberate movement before evaluating quiet breathing.</p><ol><li>Inspect format, timestamps, signal strength and gaps.</li><li>Apply documented calibration and sampling policies.</li><li>Extract, select and combine useful features.</li><li>Estimate respiration within a stated supported range.</li><li>Report quality, movement and missing-data flags.</li><li>Compare aligned estimates with ground truth, including failures and latency.</li></ol><p>A median pre-filter can reject isolated rate spikes. A Kalman tracker trades responsiveness for stability. The lab compares both trackers on the same measurements, with the same innovation clipping.</p>`,
    example:
      "Truth steps from 14 to 20 brpm at 10.5 s. Compare no-outlier and frequent-outlier presets. The median can reject spikes but adds delay; it need not improve full-window RMSE.",
    math: m`$$P^-_k=P_{k-1}+Q,\quad K_k=\frac{P^-_k}{P^-_k+R},\quad P_k=(1-K_k)P^-_k$$ $$\hat x_k=\hat x_{k-1}+K_k\operatorname{clip}(z_k-\hat x_{k-1},-2,2)$$ $$K_\infty=\frac{\sqrt{Q^2+4QR}-Q}{2R},\quad\tau=-\frac{\Delta t}{\ln(1-K_\infty)}$$<p>The lab uses $\Delta t=0.3$ s and fixed $R$. The time constant describes local, unclipped, steady-state behavior. A large clipped step responds more slowly. An adaptive $R=R_0/c$ requires a defined confidence scale and lower bound.</p><p>RMSE covers all 90 displayed samples, from 0 to 26.7 s, including the transient. The median uses five recent estimates, with shorter startup windows. Both trackers clip innovations; neither curve is the raw measurement. Clipping and median preprocessing make the usual Gaussian Kalman covariance an approximation, not a calibrated uncertainty interval.</p>`,
    limit:
      "A flat waveform can mean a blind spot, motion, lost packets or absence. Presence thresholds require deployment-specific validation. Pause candidates are not apnea diagnoses. Tracker time constants exclude acquisition, filtering and window latency.",
    quiz: "Why can a smoother curve have worse RMSE? Is tracker latency the total system latency?",
    answer:
      "Smoothing can delay real changes. Total latency also includes acquisition, filters, analysis windows and update scheduling.",
  },
  {
    id: "ch8-validation",
    title: "Validation and reproducibility",
    question: "What evidence would make the estimate trustworthy?",
    body: `<p>Use synchronized references: a respiration belt for breathing and an appropriate ECG or PPG reference for cardiac research. Align clocks and document delay corrections. A periodic trace or a high heuristic score does not establish accuracy.</p><p>Report MAE, RMSE, bias and limits of agreement, estimate coverage, empty-room false positives and response delay. Include movement, packet loss, rate changes and poor placement. Do not silently discard failures.</p><table><thead><tr><th>Control</th><th>What it tests</th></tr></thead><tbody><tr><td>Empty room; fan on/off</td><td>Periodic interference and false presence</td></tr><tr><td>Subject turns or changes seat</td><td>Orientation and geometry sensitivity</td></tr><tr><td>Different day, room and person</td><td>Generalization</td></tr><tr><td>Multiple people</td><td>Source ambiguity</td></tr><tr><td>Packet gaps</td><td>Timing integrity and stale estimates</td></tr></tbody></table>`,
    example:
      "Small error over only 20% of a recording can hide poor availability. Compare accuracy and coverage together, and state how invalid windows were handled.",
    math: m`$$\operatorname{MAE}=\frac1M\sum_i|\hat r_i-r_i|,\quad\operatorname{RMSE}=\sqrt{\frac1M\sum_i(\hat r_i-r_i)^2}$$<p>Bland–Altman analysis examines paired differences and agreement, not just correlation. Repeated overlapping windows are dependent; do not treat them as independent participants.</p><p>For machine learning, split by participant, session or room <strong>before</strong> making overlapping windows. Fit normalization, selection and hyperparameters using training data only. Otherwise neighboring windows can leak information across the train/test boundary.</p>`,
    limit:
      "Synthetic browser examples are not a clinical dataset. Tie performance claims to recorded data, protocol, hardware configuration, participant count and code version.",
    quiz: "Why is a random split of overlapping windows risky? Can high correlation coexist with bias?",
    answer:
      "Adjacent windows share measurements. Yes: an estimate can follow changes closely while consistently being too high or too low.",
  },
  {
    id: "ch4-applications",
    title: "Applications and hardware choices",
    question: "Which measurements does each task need?",
    body: `<p>Choose hardware after defining the observation you need. Multi-antenna systems offer spatial diversity and may support angle estimation. A single ESP32 receive chain does not provide simultaneous antenna ratios.</p><table><thead><tr><th>Task</th><th>Useful observations</th><th>Limitation</th></tr></thead><tbody><tr><td>Occupancy</td><td>Variance and persistent changes</td><td>Stationary people may be hard to detect</td></tr><tr><td>Gestures/activity</td><td>Spectrograms, PCA, sequence models</td><td>Room and person changes affect generalization</td></tr><tr><td>Localization</td><td>AoA in degrees/radians, ToF in seconds, Doppler in Hz</td><td>Needs calibration and independent observations</td></tr><tr><td>Respiration</td><td>Slow periodicity and complementary features</td><td>Harmonics, interference and multiple people</td></tr></tbody></table><table><thead><tr><th>Platform</th><th>Use</th><th>Check first</th></tr></thead><tbody><tr><td>Intel 5300</td><td>Legacy multi-antenna research</td><td>Host, driver and kernel compatibility</td></tr><tr><td>Nexmon-compatible devices</td><td>CSI on selected Broadcom hardware</td><td>Exact chipset, firmware, antennas and bandwidth</td></tr><tr><td>ESP32 / ESP32-S3</td><td>Standalone acquisition and DSP</td><td>Chip-specific fields and resource limits</td></tr><tr><td>SDR</td><td>Raw I/Q, custom waveforms and clocks</td><td>Calibration, synchronization, host throughput and cost</td></tr></tbody></table>`,
    example:
      "A single-antenna respiration pipeline cannot create missing array measurements for angle of arrival. A simpler device may still be suitable for controlled periodic-motion experiments.",
    math: "<p>Angle, delay and Doppler describe different dimensions. MUSIC and related methods require explicit array/channel assumptions, covariance estimation and calibration. They are not unconditional replacements for bandwidth or antennas.</p>",
    limit:
      "Breathing and cardiac micro-motion have different displacement scales. Wider bandwidth improves delay information but does not guarantee accurate localization. A single scalar trace can be non-identifiable when multiple sources contribute.",
    quiz: "What helps angle estimation? Can one link separate any number of people?",
    answer:
      "Calibrated spatial measurements across antennas or links help. Separating people requires enough independent observations and appropriate assumptions.",
  },
  {
    id: "extensions",
    title: "Extensions and research directions",
    question: "What should come after a working baseline?",
    body: `<p>Extend one question at a time. Keep a simple comparator and use ablations: remove one stage to test its contribution under the same held-out evaluation.</p><ul><li><strong>Spatial diversity:</strong> antenna ratios, multiple links, calibration and joint angle/delay estimation.</li><li><strong>Time-frequency analysis:</strong> STFT windows, Doppler spectrograms and nonstationary motion.</li><li><strong>Learning:</strong> PCA versus learned features, domain shift and subject-independent evaluation.</li><li><strong>Multiple sources:</strong> identifiability, source counting and separation limits.</li><li><strong>Heartbeat:</strong> smaller motion, respiration harmonics, separate preprocessing and synchronized ECG/PPG validation.</li><li><strong>Deployment:</strong> consent, privacy, retention policies, drift monitoring and unavailable-estimate handling.</li></ul>`,
    example:
      "Before adding a neural network, compare it with a simple periodicity or variance baseline in a different room and participant. Added complexity needs measured benefit.",
    math: "<p>A research question specifies the target quantity, available measurements, assumptions, baseline, failure conditions and validation protocol. Keep exploratory ideas separate from demonstrated capabilities.</p>",
    limit:
      "This tutorial does not establish validated heartbeat extraction, reliable multi-person separation or clinical monitoring. Each extension requires additional measurements and evaluation.",
    quiz: "What does an ablation reveal? Why keep a simple baseline?",
    answer:
      "It measures the contribution of a component under a fixed evaluation. A baseline reveals whether complexity provides a real improvement.",
  },
];
export const glossary = {
  CSI: "Complex channel measurements at selected subcarriers.",
  RSSI: "An aggregate received-signal-strength indicator.",
  "I/Q": "Real and imaginary coordinates.",
  "CIR / CFR": "Channel impulse response / channel frequency response.",
  OFDM: "Transmission using many orthogonal frequency tones.",
  LTF: "Long training field used for channel estimation.",
  "CFO / SFO / PDD":
    "Carrier-frequency offset / sampling-frequency offset / packet-detection delay.",
  AGC: "Automatic gain control.",
  "AoA / ToF": "Angle of arrival / time of flight.",
  "FIR / IIR": "Finite / infinite impulse response filters.",
  MAD: "Median absolute deviation, a robust spread statistic.",
  brpm: "Breaths per minute; frequency in Hz multiplied by 60.",
  SNR: "Signal-to-noise power ratio; requires a defined signal and noise model.",
  "Ground truth": "An independent reference used for evaluation.",
  Coverage: "Fraction of observation time with an available estimate.",
};
