<script setup lang="ts">
import { computed } from 'vue';
import NumberField from '@/components/NumberField.vue';
import Toggle from '@/components/Toggle.vue';
import { AMBIENT_PRESETS, type AmbientPreset } from '@/lib/ambient/types';
import { useSettingsStore } from '@/stores/settings';

const store = useSettingsStore();
const p = computed(() => store.data.player);

// 当前参数与某个预设完全一致时高亮该预设，否则显示「自定义」
const ambientPreset = computed<AmbientPreset | ''>({
  get: () => {
    const a = p.value.ambientLight;
    const keys = Object.keys(AMBIENT_PRESETS) as AmbientPreset[];
    return (
      keys.find((key) => {
        const preset = AMBIENT_PRESETS[key];
        return (
          a.strength === preset.strength &&
          a.spread === preset.spread &&
          a.smoothing === preset.smoothing &&
          a.blur === preset.blur &&
          a.saturation === preset.saturation
        );
      }) ?? ''
    );
  },
  set: (value) => {
    if (!value) return;
    Object.assign(p.value.ambientLight, AMBIENT_PRESETS[value]);
    p.value.ambientLight.preset = value;
  },
});

function clearSpeedMemory(): void {
  store.data.player.speedMemory.lastSpeed = 1;
  store.data.player.speedMemory.channelSpeeds = {};
}
</script>

<template>
  <div class="panel">
    <section class="card">
      <h2 class="card-title">倍速记忆</h2>
      <p class="card-desc">解决"YouTube 不记住倍速"这个最高频痛点。切换视频后自动套用记忆值。</p>
      <Toggle
        v-model="p.speedMemory.enabled"
        label="启用倍速记忆"
        description="每次进入视频页时自动应用记忆倍速；手动改速后立即更新记忆值。"
      />
      <Toggle
        v-model="p.speedMemory.perChannel"
        label="按频道分别记忆"
        description="学习类频道与娱乐类频道可以各自保持不同倍速。"
        :disabled="!p.speedMemory.enabled"
      />
      <NumberField
        v-model="p.speedMemory.defaultSpeed"
        label="默认倍速"
        description="没有任何记忆值时使用的初始倍速。"
        :min="0.25"
        :max="4"
        :step="0.05"
        unit="x"
        :disabled="!p.speedMemory.enabled"
      />
      <div class="row">
        <div class="row-text">
          <div class="row-label">当前记忆值</div>
          <div class="row-desc">
            {{ p.speedMemory.lastSpeed.toFixed(2) }}x ·
            {{ Object.keys(p.speedMemory.channelSpeeds).length }} 个频道单独记忆
          </div>
        </div>
        <div class="row-control">
          <button type="button" class="btn" @click="clearSpeedMemory">清除记忆</button>
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">精确倍速</h2>
      <p class="card-desc">YouTube 原生只支持 0.25 步进，这里可按更细粒度调整。</p>
      <NumberField
        v-model="p.preciseSpeed.step"
        label="步进值"
        description="使用快捷键加速/减速时每次变化的幅度。"
        :min="0.01"
        :max="0.5"
        :step="0.01"
        unit="x"
      />
    </section>

    <section class="card">
      <h2 class="card-title">播放模式</h2>
      <p class="card-desc">针对挂机听歌、播客等长时播放场景。</p>
      <Toggle
        v-model="p.playlist.disableAutoplay"
        label="关闭自动连播"
        description="进入视频页时自动关掉播放器的连播开关，避免睡着后无限播放。"
      />
    </section>

    <section class="card">
      <h2 class="card-title">宽屏增强</h2>
      <Toggle
        v-model="p.widescreen.enabled"
        label="启用宽屏增强"
        description="通过覆盖 YouTube 自己的 CSS 变量调整剧场模式下的布局。"
      />
      <Toggle
        v-model="p.widescreen.scrollToComments"
        label="进入剧场模式时定位评论区"
        description="切换到剧场模式后自动平滑滚动到评论区顶部。"
        :disabled="!p.widescreen.enabled"
      />
      <NumberField
        v-model="p.widescreen.secondaryWidth"
        label="右侧栏宽度"
        description="剧场模式下的推荐列表宽度（YouTube 默认 402px）。"
        :min="300"
        :max="720"
        :step="10"
        unit="px"
        :disabled="!p.widescreen.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">
        音量均衡
        <span class="badge warn">实验性</span>
      </h2>
      <p class="card-desc">
        通过 Web Audio 接管音频链路，用 RMS 估算把不同视频的响度拉向统一目标。若浏览器因跨域/DRM 拒绝接管，会自动恢复原始音量控制。
      </p>
      <Toggle
        v-model="p.volumeLeveling.enabled"
        label="启用音量均衡"
        description="播放列表里响度忽大忽小时效果最明显。"
      />
      <NumberField
        v-model="p.volumeLeveling.targetDb"
        label="目标响度"
        description="越接近 0 越响；-18 dBFS 是网络视频的常见基准。"
        :min="-40"
        :max="-6"
        :step="0.5"
        unit="dB"
        :disabled="!p.volumeLeveling.enabled"
      />
      <NumberField
        v-model="p.volumeLeveling.strength"
        label="修正强度"
        description="0 = 完全不动，1 = 最大幅度向目标靠拢。"
        :min="0"
        :max="1"
        :step="0.05"
        :disabled="!p.volumeLeveling.enabled"
      />
    </section>

    <section class="card">
      <h2 class="card-title">视频环境光</h2>
      <p class="card-desc">
        把正在播放的画面颜色铺到整个播放页背景（类似哔哩哔哩的页面环境光）：视频四周的光晕随画面实时变化，页面容器透明化后光晕从标题、右侧推荐、评论区后方透出。
      </p>
      <Toggle
        v-model="p.ambientLight.enabled"
        label="启用环境光"
        description="修改后需点击底部「保存设置」生效。"
      />
      <div class="row">
        <div class="row-text">
          <div class="row-label">生效范围</div>
          <div class="row-desc">
            仅普通页面：只在默认 / 剧场模式点亮整页背景；整页 + 全屏：进入全屏后光晕填满视频黑边；仅全屏黑边：平时不显示，只在全屏黑边区域生效。
          </div>
        </div>
        <div class="row-control">
          <select
            v-model="p.ambientLight.scope"
            class="input"
            aria-label="生效范围"
            :disabled="!p.ambientLight.enabled"
          >
            <option value="page">仅普通页面</option>
            <option value="all">整页 + 全屏</option>
            <option value="letterbox">仅全屏黑边</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div class="row-text">
          <div class="row-label">光效预设</div>
          <div class="row-desc">
            柔和：低强度、小范围；影院：均衡；炫彩：高强度、铺满整页、高饱和。手动改动下面参数后会显示为「自定义」。
          </div>
        </div>
        <div class="row-control">
          <select
            v-model="ambientPreset"
            class="input"
            aria-label="光效预设"
            :disabled="!p.ambientLight.enabled"
          >
            <option value="" disabled>自定义</option>
            <option value="soft">柔和</option>
            <option value="cinema">影院</option>
            <option value="vivid">炫彩</option>
          </select>
        </div>
      </div>
      <NumberField
        v-model="p.ambientLight.strength"
        label="光晕强度"
        description="0~100 以透明度减弱，超过 100 额外提亮，0 相当于关闭。"
        :min="0"
        :max="150"
        :step="5"
        unit="%"
        :disabled="!p.ambientLight.enabled"
      />
      <NumberField
        v-model="p.ambientLight.spread"
        label="扩散范围"
        description="0~40 为贴近视频的局部光晕，40~100 平滑扩展到铺满整个视口。"
        :min="0"
        :max="100"
        :step="5"
        unit="%"
        :disabled="!p.ambientLight.enabled || p.ambientLight.diffusion === 'poisson'"
      />
      <NumberField
        v-model="p.ambientLight.smoothing"
        label="过渡平滑"
        description="越大颜色过渡越柔和，但跟随画面变化越慢；0 为逐帧直出。"
        :min="0"
        :max="95"
        :step="5"
        unit="%"
        :disabled="!p.ambientLight.enabled"
      />
      <NumberField
        v-model="p.ambientLight.saturation"
        label="饱和度"
        description="100% 为原色，越高颜色越鲜艳。"
        :min="50"
        :max="200"
        :step="10"
        unit="%"
        :disabled="!p.ambientLight.enabled"
      />
      <NumberField
        v-model="p.ambientLight.blur"
        label="模糊半径"
        description="仅高斯模糊模式生效，越大光晕越柔和。"
        :min="20"
        :max="140"
        :step="4"
        unit="px"
        :disabled="!p.ambientLight.enabled || p.ambientLight.diffusion === 'poisson'"
      />
      <div class="row">
        <div class="row-text">
          <div class="row-label">渲染算法</div>
          <div class="row-desc">
            高斯模糊：性能好、过渡自然（默认）；泊松扩散：颜色沿视频边缘向外扩散并逐渐透明，没有模糊，观感更像光从画面里流出来，CPU 占用更高。
          </div>
        </div>
        <div class="row-control">
          <select
            v-model="p.ambientLight.diffusion"
            class="input"
            aria-label="渲染算法"
            :disabled="!p.ambientLight.enabled"
          >
            <option value="gaussian">高斯模糊</option>
            <option value="poisson">泊松扩散</option>
          </select>
        </div>
      </div>
      <template v-if="p.ambientLight.diffusion === 'poisson'">
        <div class="row">
          <div class="row-text">
            <div class="row-label">扩散精度</div>
            <div class="row-desc">求解网格分辨率，越高颜色过渡越细腻，CPU 占用也越高。</div>
          </div>
          <div class="row-control">
            <select
              v-model="p.ambientLight.diffusionQuality"
              class="input"
              aria-label="扩散精度"
              :disabled="!p.ambientLight.enabled"
            >
              <option value="ultra-low">极低（80×45）</option>
              <option value="low">低（112×63）</option>
              <option value="medium">中（160×90）</option>
              <option value="high">高（224×126）</option>
              <option value="ultra-high">极高（320×180）</option>
            </select>
          </div>
        </div>
        <NumberField
          v-model="p.ambientLight.diffusionDecay"
          label="衰减速度"
          description="越大颜色向外扩散得越短、越快淡出；0 为不衰减。"
          :min="0"
          :max="100"
          :step="5"
          unit="%"
          :disabled="!p.ambientLight.enabled"
        />
        <NumberField
          v-model="p.ambientLight.diffusionIterations"
          label="求解迭代次数"
          description="越大扩散越充分，帧耗时也越高；性能不足时会自动临时降档。"
          :min="4"
          :max="32"
          :step="1"
          :disabled="!p.ambientLight.enabled"
        />
        <NumberField
          v-model="p.ambientLight.diffusionFeather"
          label="外边界羽化"
          description="画布最外圈的淡出格数，避免光晕矩形边缘出现硬边。"
          :min="0"
          :max="4"
          :step="1"
          :disabled="!p.ambientLight.enabled"
        />
      </template>
      <div class="row">
        <div class="row-text">
          <div class="row-label">渲染帧率上限</div>
          <div class="row-desc">
            环境光跟随视频画面刷新的最高帧率。30 帧已足够顺滑且更省电；60 帧在动作场景里过渡更跟手，但 GPU 占用更高。
          </div>
        </div>
        <div class="row-control">
          <select
            v-model.number="p.ambientLight.fps"
            class="input"
            aria-label="渲染帧率上限"
            :disabled="!p.ambientLight.enabled"
          >
            <option :value="30">30 帧</option>
            <option :value="45">45 帧</option>
            <option :value="60">60 帧</option>
          </select>
        </div>
      </div>
    </section>
  </div>
</template>
