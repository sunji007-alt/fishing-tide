/**
 * FishingTide - メインアプリケーション
 * Open-Meteo APIを使用して天気・潮汐データを取得し表示
 */

// ===============================================
// 設定
// ===============================================
const CONFIG = {
    // Open-Meteo API endpoints
    weatherApi: 'https://api.open-meteo.com/v1/forecast',
    marineApi: 'https://marine-api.open-meteo.com/v1/marine',
    geocodingApi: 'https://geocoding-api.open-meteo.com/v1/search',

    // デフォルト位置（東京湾）
    defaultLocation: {
        lat: 35.6225,
        lon: 139.7838,
        name: '東京湾'
    },

    // 天気アイコンマッピング
    weatherIcons: {
        0: '☀️',   // 快晴
        1: '🌤️',  // 晴れ
        2: '⛅',   // 一部曇り
        3: '☁️',   // 曇り
        45: '🌫️', // 霧
        48: '🌫️', // 着氷性の霧
        51: '🌧️', // 弱い霧雨
        53: '🌧️', // 霧雨
        55: '🌧️', // 強い霧雨
        56: '🌧️', // 着氷性の弱い霧雨
        57: '🌧️', // 着氷性の霧雨
        61: '🌧️', // 弱い雨
        63: '🌧️', // 雨
        65: '🌧️', // 強い雨
        66: '🌧️', // 着氷性の弱い雨
        67: '🌧️', // 着氷性の雨
        71: '🌨️', // 弱い雪
        73: '🌨️', // 雪
        75: '🌨️', // 強い雪
        77: '🌨️', // 霰
        80: '🌦️', // 弱いにわか雨
        81: '🌦️', // にわか雨
        82: '🌦️', // 激しいにわか雨
        85: '🌨️', // にわか雪
        86: '🌨️', // 激しいにわか雪
        95: '⛈️', // 雷雨
        96: '⛈️', // 雷雨（雹を伴う）
        99: '⛈️', // 激しい雷雨
    },

    // 風向を日本語に変換
    windDirections: ['北', '北北東', '北東', '東北東', '東', '東南東', '南東', '南南東',
        '南', '南南西', '南西', '西南西', '西', '西北西', '北西', '北北西'],

    // 潮の種類
    tideTypes: ['大潮', '中潮', '小潮', '長潮', '若潮', '中潮', '大潮']
};

// 簡易パスワード（デプロイ用）
const APP_PASSWORD = '19871228';

// ===============================================
// 状態管理
// ===============================================
const state = {
    location: {
        lat: 35.6812, // 東京デフォルト
        lon: 139.7671,
        name: '東京'
    },
    weatherData: null,
    marineData: null,
    tideChart: null,
    selectedDay: 0,
    favorites: []
};

// ===============================================
// ユーティリティ関数
// ===============================================

/**
 * 風向の角度を日本語に変換
 */
function getWindDirection(degrees) {
    const index = Math.round(degrees / 22.5) % 16;
    return CONFIG.windDirections[index];
}

/**
 * 天気コードからアイコンを取得
 */
function getWeatherIcon(code) {
    return CONFIG.weatherIcons[code] || '🌡️';
}

/**
 * 月齢から潮の種類を判定
 * 0: 新月 (大潮), 15: 満月 (大潮)
 */
function getTideType(date) {
    // 基準新月: 2000年1月6日 18:14
    const referenceDate = new Date(2000, 0, 6, 18, 14);
    const diff = date - referenceDate;
    const days = diff / (1000 * 60 * 60 * 24);
    const lunarCycle = 29.530588853;

    // 現在の月齢 (0.0 - 29.5)
    const moonAge = days % lunarCycle;
    const age = moonAge < 0 ? moonAge + lunarCycle : moonAge;

    // 潮の種類を判定
    // 大潮: 新月・満月の前後
    if (age <= 2.5 || (age >= 13.5 && age <= 17.5) || age >= 27.5) {
        return '大潮';
    }
    // 中潮: 大潮の前後の期間
    else if ((age > 2.5 && age <= 6.5) || (age > 10.5 && age < 13.5) || (age > 17.5 && age <= 21.5) || (age > 25.5 && age < 27.5)) {
        return '中潮';
    }
    // 小潮: 上弦・下弦の前後
    else if ((age > 6.5 && age <= 9.5) || (age > 21.5 && age <= 24.5)) {
        return '小潮';
    }
    // 長潮: 小潮の翌日
    else if ((age > 9.5 && age <= 10.5) || (age > 24.5 && age <= 25.5)) {
        return '長潮';
    }
    // 若潮: 長潮の翌日
    else {
        return '若潮';
    }
}

/**
 * 潮汐データをシミュレート（月齢ベースの潮汐曲線を生成）
 */
function generateTideData(dayOffset = 0) {
    const data = [];
    const date = new Date();
    date.setDate(date.getDate() + dayOffset);
    const moonPhase = getMoonPhase(date);

    for (let hour = 0; hour < 24; hour++) {
        // 半日周期の潮汐をシミュレート（月齢に基づく）
        const t1 = (hour / 12.42) * 2 * Math.PI + moonPhase;
        const t2 = (hour / 24) * 2 * Math.PI;
        const height = 150 + 80 * Math.sin(t1) + 20 * Math.sin(t2);
        data.push({ hour, height });
    }

    return data;
}

/**
 * 月相を取得（ラジアン）
 */
function getMoonPhase(date) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();

    // 2000年1月6日の新月を基準
    const referenceDate = new Date(2000, 0, 6, 18, 14);
    const diff = date - referenceDate;
    const days = diff / (1000 * 60 * 60 * 24);
    const lunarCycle = 29.530588853;
    const phase = (days % lunarCycle) / lunarCycle * 2 * Math.PI;

    return phase;
}

/**
 * 満潮・干潮の時刻を抽出
 */
function extractTideTimes(tideData) {
    const highTides = [];
    const lowTides = [];

    for (let i = 1; i < tideData.length - 1; i++) {
        const prev = tideData[i - 1].height;
        const curr = tideData[i].height;
        const next = tideData[i + 1].height;

        if (curr > prev && curr > next) {
            highTides.push({ hour: tideData[i].hour, height: curr });
        } else if (curr < prev && curr < next) {
            lowTides.push({ hour: tideData[i].hour, height: curr });
        }
    }

    return { highTides, lowTides };
}

/**
 * 釣りスコアを計算（0-100）
 */
function calculateFishingScore(weather, marine, tideType) {
    let score = 50;
    const reasons = [];

    // 天気の影響（晴れ・曇りが良い）
    const weatherCode = weather.weathercode;
    if (weatherCode === 0 || weatherCode === 1) {
        score += 15;
        reasons.push('良い天気');
    } else if (weatherCode === 2 || weatherCode === 3) {
        score += 10;
        reasons.push('曇り空');
    } else if (weatherCode >= 51 && weatherCode < 70) {
        score -= 20;
        reasons.push('雨');
    } else if (weatherCode >= 95) {
        score -= 40;
        reasons.push('雷雨');
    }

    // 風速の影響
    const windSpeed = weather.windspeed;
    if (windSpeed < 3) {
        score += 15;
        reasons.push('穏やかな風');
    } else if (windSpeed < 7) {
        score += 5;
    } else if (windSpeed < 10) {
        score -= 10;
        reasons.push('やや強風');
    } else {
        score -= 25;
        reasons.push('強風');
    }

    // 気圧変化の影響（安定が良い）
    // TODO: 気圧データがあれば考慮

    // 潮の影響
    if (tideType === '大潮') {
        score += 20;
        reasons.push('大潮で活性UP');
    } else if (tideType === '中潮') {
        score += 10;
    } else if (tideType === '小潮') {
        score -= 5;
    } else if (tideType === '長潮') {
        score -= 10;
    }

    // 波高の影響
    if (marine && marine.wave_height !== undefined) {
        const waveHeight = marine.wave_height;
        if (waveHeight < 0.5) {
            score += 10;
            reasons.push('穏やかな海');
        } else if (waveHeight < 1.5) {
            score += 5;
        } else if (waveHeight < 2.5) {
            score -= 10;
        }
        else {
            score -= 25;
            reasons.push('荒れた海');
        }
    }

    // スコアを0-100に正規化
    score = Math.max(0, Math.min(100, score));

    return { score, reasons };
}

/**
 * スコアからメッセージを生成
 */
function getScoreMessage(score) {
    if (score >= 80) return '🎣 絶好の釣り日和！今日を逃す手はありません！';
    if (score >= 65) return '🎣 良いコンディション！釣果が期待できます。';
    if (score >= 50) return '🎣 まずまずの条件。狙い目の時間帯を選びましょう。';
    if (score >= 35) return '⚠️ やや厳しい条件。無理は禁物です。';
    return '❌ 今日は釣りを控えた方が良さそうです。';
}

/**
 * スコアをスター表示に変換
 */
function getScoreStars(score) {
    const fullStars = Math.floor(score / 20);
    const halfStar = (score % 20) >= 10;
    let stars = '⭐'.repeat(fullStars);
    if (halfStar && fullStars < 5) stars += '✨';
    return stars || '☆';
}

/**
 * ベストタイムを計算
 */
function getBestFishingTime(tideData, tideType) {
    // 満潮・干潮の前後が良い時間
    const { highTides, lowTides } = extractTideTimes(tideData);
    const bestTimes = [];

    highTides.forEach(t => {
        const start = Math.max(0, t.hour - 2);
        const end = Math.min(23, t.hour + 1);
        bestTimes.push(`${start}時〜${end}時（満潮前後）`);
    });

    lowTides.forEach(t => {
        const start = Math.max(0, t.hour - 1);
        const end = Math.min(23, t.hour + 2);
        bestTimes.push(`${start}時〜${end}時（干潮前後）`);
    });

    return bestTimes.slice(0, 2);
}

/**
 * 日付をフォーマット
 */
function formatDate(date, format = 'full') {
    const days = ['日', '月', '火', '水', '木', '金', '土'];
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const dayOfWeek = days[date.getDay()];

    if (format === 'full') {
        return `${year}年${month}月${day}日（${dayOfWeek}）`;
    } else if (format === 'short') {
        return `${month}/${day}(${dayOfWeek})`;
    } else if (format === 'day') {
        return dayOfWeek;
    }
    return `${month}/${day}`;
}

// ===============================================
// API通信
// ===============================================

/**
 * 天気データを取得
 */
async function fetchWeatherData(lat, lon) {
    const params = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,weathercode,windspeed_10m,winddirection_10m',
        daily: 'weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,windspeed_10m_max',
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weathercode,windspeed_10m,winddirection_10m',
        timezone: 'Asia/Tokyo',
        forecast_days: 16
    });

    const response = await fetch(`${CONFIG.weatherApi}?${params}`);
    if (!response.ok) throw new Error('天気データの取得に失敗しました');
    return response.json();
}

/**
 * 海洋データを取得
 */
async function fetchMarineData(lat, lon) {
    const params = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        hourly: 'wave_height,wave_period,swell_wave_height,sea_surface_temperature',
        daily: 'wave_height_max,wave_period_max',
        timezone: 'Asia/Tokyo',
        forecast_days: 16
    });

    const response = await fetch(`${CONFIG.marineApi}?${params}`);
    if (!response.ok) throw new Error('海洋データの取得に失敗しました');
    return response.json();
}

/**
 * 位置情報から地名を逆ジオコーディング
 */
async function reverseGeocode(lat, lon) {
    try {
        const params = new URLSearchParams({
            latitude: lat,
            longitude: lon,
            language: 'ja'
        });

        // Open-Meteoは逆ジオコーディングをサポートしていないため、
        // 近くの都市名を検索
        const cityParams = new URLSearchParams({
            name: '',
            count: 1,
            language: 'ja',
            latitude: lat,
            longitude: lon
        });

        // 暫定的に座標から推定
        return `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;
    } catch (error) {
        return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
    }
}

/**
 * 特定の日付の詳細データをダッシュボードに表示
 */
function updateDashboardForDate(dayOffset = 0) {
    const { weatherData, marineData, location } = state;
    if (!weatherData) return;

    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + dayOffset);
    const isToday = dayOffset === 0;

    // ヘッダー情報
    updateLocationName(location.name);
    document.getElementById('current-date').textContent = formatDate(targetDate);

    // 潮汐情報（月齢ベースなので常に計算可能）
    const tideData = generateTideData(dayOffset);
    const tideType = getTideType(targetDate);
    updateTideInfo(tideData, tideType);

    // 天気・海況・スコア（データがある期間のみ）
    const forecastDays = weatherData.daily.time.length;
    const hasForecastData = dayOffset < forecastDays;
    let weather = null;
    let marine = null;
    const currentHour = new Date().getHours();
    const hourIndex = isToday ? currentHour : 12; // 今日以外は正午のデータを表示

    if (hasForecastData) {
        // 天気情報
        weather = {
            weathercode: weatherData.daily.weathercode[dayOffset],
            temperature_2m: weatherData.daily.temperature_2m_max[dayOffset], // 日別表示時は最高気温
            apparent_temperature: weatherData.daily.temperature_2m_max[dayOffset],
            precipitation: weatherData.daily.precipitation_probability_max[dayOffset],
            relative_humidity_2m: 50, // 簡易
            windspeed_10m: weatherData.daily.windspeed_10m_max[dayOffset],
            winddirection_10m: 0 // 簡易
        };

        // 今日だけ詳細な「現在」データを表示
        if (isToday) {
            updateCurrentWeather(weatherData.current);
        } else {
            // 他の日は日別予報の概要を表示
            document.getElementById('weather-icon').textContent = getWeatherIcon(weather.weathercode);
            document.getElementById('weather-temp').textContent = `${Math.round(weather.temperature_2m)}°C`;
            document.getElementById('weather-feels').textContent = `${Math.round(weather.apparent_temperature)}°C`;
            document.getElementById('weather-precip').textContent = `${weather.precipitation}%`;
            document.getElementById('weather-humidity').textContent = '--%';

            // 風（日別最大）
            document.getElementById('wind-speed').textContent = `${weather.windspeed_10m.toFixed(1)} m/s`;
            document.getElementById('wind-dir-text').textContent = '最大';
            document.getElementById('wind-direction').style.transform = `rotate(0deg)`;
        }

        // 海況情報
        if (marineData) {
            const hIdx = dayOffset * 24 + hourIndex;
            marine = {
                wave_height: marineData.hourly.wave_height[hIdx],
                wave_period: marineData.hourly.wave_period[hIdx],
                sea_surface_temperature: marineData.hourly.sea_surface_temperature[hIdx],
                swell_wave_height: marineData.hourly.swell_wave_height[hIdx]
            };
            updateMarineInfo(marineData.hourly, hIdx);
        }

        // 釣りスコア（詳細）
        updateFishingScore(
            isToday ? weatherData.current : {
                weathercode: weather.weathercode,
                windspeed: weather.windspeed_10m
            },
            marine,
            tideType,
            tideData
        );
    } else {
        // 17日目以降（潮汐のみ）
        document.getElementById('weather-icon').textContent = '❓';
        document.getElementById('weather-temp').textContent = '--°C';
        document.getElementById('weather-feels').textContent = '--°C';
        document.getElementById('weather-precip').textContent = '--%';
        document.getElementById('weather-humidity').textContent = '--%';
        document.getElementById('wind-speed').textContent = '-- m/s';
        document.getElementById('wind-dir-text').textContent = '--';

        document.getElementById('wave-height').textContent = '-- m';
        document.getElementById('wave-period').textContent = '-- 秒';
        document.getElementById('sea-temp').textContent = '--°C';
        document.getElementById('swell-height').textContent = '-- m';

        // スコア表示のリセット
        document.getElementById('score-value').textContent = '--';
        document.getElementById('score-stars').textContent = '☆☆☆☆☆';
        document.getElementById('score-message').textContent = 'この日の天気予報データはありません。潮汐情報のみ表示しています。';
        document.getElementById('best-time').innerHTML = '';
        document.querySelector('.score-circle').style.background = 'var(--gradient-night)';
    }

    // カードの強調表示を更新
    document.querySelectorAll('.forecast-day').forEach((card, idx) => {
        if (idx === dayOffset) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
}

/**
 * 現在の天気を更新
 */
function updateCurrentWeather(current) {
    document.getElementById('weather-icon').textContent = getWeatherIcon(current.weathercode);
    document.getElementById('weather-temp').textContent = `${Math.round(current.temperature_2m)}°C`;
    document.getElementById('weather-feels').textContent = `${Math.round(current.apparent_temperature)}°C`;
    document.getElementById('weather-precip').textContent = `${current.precipitation || 0}mm`;
    document.getElementById('weather-humidity').textContent = `${current.relative_humidity_2m}%`;

    // 風
    document.getElementById('wind-speed').textContent = `${current.windspeed_10m.toFixed(1)} m/s`;
    document.getElementById('wind-dir-text').textContent = getWindDirection(current.winddirection_10m);
    document.getElementById('wind-direction').style.transform = `rotate(${current.winddirection_10m + 180}deg)`;
}

/**
 * 潮汐情報を更新
 */
function updateTideInfo(tideData, tideType) {
    document.getElementById('tide-type').textContent = tideType;

    const { highTides, lowTides } = extractTideTimes(tideData);

    // 満潮
    document.getElementById('high-tide-1').textContent = highTides[0] ?
        `${String(highTides[0].hour).padStart(2, '0')}:00` : '--:--';
    document.getElementById('high-tide-2').textContent = highTides[1] ?
        `${String(highTides[1].hour).padStart(2, '0')}:00` : '--:--';

    // 干潮
    document.getElementById('low-tide-1').textContent = lowTides[0] ?
        `${String(lowTides[0].hour).padStart(2, '0')}:00` : '--:--';
    document.getElementById('low-tide-2').textContent = lowTides[1] ?
        `${String(lowTides[1].hour).padStart(2, '0')}:00` : '--:--';

    // チャート描画
    if (state.tideChart) {
        state.tideChart.draw(tideData);
    }
}

/**
 * 海況情報を更新
 */
function updateMarineInfo(marineHourly, hourIndex) {
    const waveHeight = marineHourly.wave_height?.[hourIndex];
    const wavePeriod = marineHourly.wave_period?.[hourIndex];
    const seaTemp = marineHourly.sea_surface_temperature?.[hourIndex];
    const swellHeight = marineHourly.swell_wave_height?.[hourIndex];

    document.getElementById('wave-height').textContent = waveHeight !== undefined ?
        `${waveHeight.toFixed(1)} m` : '-- m';
    document.getElementById('wave-period').textContent = wavePeriod !== undefined ?
        `${wavePeriod.toFixed(1)} 秒` : '-- 秒';
    document.getElementById('sea-temp').textContent = seaTemp !== undefined ?
        `${seaTemp.toFixed(1)}°C` : '--°C';
    document.getElementById('swell-height').textContent = swellHeight !== undefined ?
        `${swellHeight.toFixed(1)} m` : '-- m';
}

/**
 * 釣りスコアを更新
 */
function updateFishingScore(weather, marine, tideType, tideData) {
    const { score, reasons } = calculateFishingScore(weather, marine, tideType);

    document.getElementById('score-value').textContent = score;
    document.getElementById('score-stars').textContent = getScoreStars(score);
    document.getElementById('score-message').textContent = getScoreMessage(score);

    // ベストタイム
    const bestTimes = getBestFishingTime(tideData, tideType);
    const bestTimeEl = document.getElementById('best-time');
    if (bestTimes.length > 0) {
        bestTimeEl.innerHTML = `🕐 おすすめ時間帯: ${bestTimes[0]}`;
    } else {
        bestTimeEl.innerHTML = '';
    }

    // スコア円のグラデーション調整
    const scoreCircle = document.querySelector('.score-circle');
    if (score >= 65) {
        scoreCircle.style.background = 'linear-gradient(135deg, #00e676 0%, #00b4d8 100%)';
    } else if (score >= 40) {
        scoreCircle.style.background = 'linear-gradient(135deg, #00d4ff 0%, #7b61ff 100%)';
    } else {
        scoreCircle.style.background = 'linear-gradient(135deg, #ff6b6b 0%, #ff9800 100%)';
    }
}

/**
 * 週間予報を更新
 */
function updateWeeklyForecast(weatherDaily, marineDaily) {
    const container = document.getElementById('weekly-forecast');
    container.innerHTML = '';

    const today = new Date();
    const totalDays = 30;
    const weatherDays = weatherDaily ? weatherDaily.time.length : 0;

    let bestDayIndex = -1;
    let bestScore = -1;

    // 30日分のスコアを計算
    const allDays = [];
    for (let i = 0; i < totalDays; i++) {
        const date = new Date(today);
        date.setDate(today.getDate() + i);
        const tideType = getTideType(date);

        let weather = null;
        let marine = null;
        let hasWeatherData = i < weatherDays;

        if (hasWeatherData) {
            weather = {
                weathercode: weatherDaily.weathercode[i],
                windspeed: weatherDaily.windspeed_10m_max[i]
            };
            marine = marineDaily ? {
                wave_height: marineDaily.wave_height_max?.[i]
            } : null;
        }

        // スコア計算（天気データがない場合は潮汐のみで計算）
        const { score } = hasWeatherData
            ? calculateFishingScore(weather, marine, tideType)
            : calculateTideOnlyScore(tideType);

        allDays.push({
            date,
            tideType,
            weather,
            marine,
            score,
            hasWeatherData
        });

        if (score > bestScore) {
            bestScore = score;
            bestDayIndex = i;
        }
    }

    // カードを生成
    allDays.forEach((day, i) => {
        const isToday = day.date.toDateString() === today.toDateString();
        const isBest = i === bestDayIndex;

        const card = document.createElement('div');
        card.className = `forecast-day${isBest ? ' best' : ''}${!day.hasWeatherData ? ' tide-only' : ''}`;

        if (day.hasWeatherData) {
            // 天気データあり（1-16日目）
            card.innerHTML = `
                <div class="forecast-date">${formatDate(day.date, 'short')}</div>
                <div class="forecast-day-name">${isToday ? '今日' : formatDate(day.date, 'day')}</div>
                <div class="forecast-icon">${getWeatherIcon(day.weather.weathercode)}</div>
                <div class="forecast-temp">
                    ${Math.round(weatherDaily.temperature_2m_max[i])}° / ${Math.round(weatherDaily.temperature_2m_min[i])}°
                </div>
                <div class="forecast-score">
                    <span class="forecast-score-value">${day.score}</span>
                    <span>点</span>
                </div>
            `;
        } else {
            // 潮汐のみ（17-30日目）- スコアは表示しない
            card.innerHTML = `
                <div class="forecast-date">${formatDate(day.date, 'short')}</div>
                <div class="forecast-day-name">${formatDate(day.date, 'day')}</div>
                <div class="forecast-icon tide-icon">🌊</div>
                <div class="forecast-tide-type">${day.tideType}</div>
            `;
        }

        container.appendChild(card);

        // クリックイベントを追加
        card.addEventListener('click', () => {
            updateDashboardForDate(i);
        });
    });
}

/**
 * 潮汐のみでスコアを計算（天気データなし用）
 */
function calculateTideOnlyScore(tideType) {
    let score = 50;

    // 潮の影響のみで計算
    if (tideType === '大潮') {
        score += 25;
    } else if (tideType === '中潮') {
        score += 15;
    } else if (tideType === '小潮') {
        score += 0;
    } else if (tideType === '長潮') {
        score -= 5;
    } else if (tideType === '若潮') {
        score += 5;
    }

    return { score, reasons: [tideType] };
}

/**
 * 1年分の潮汐カレンダーを生成
 */
function updateYearlyTideCalendar() {
    const container = document.getElementById('yearly-calendar-container');
    if (!container) return;
    container.innerHTML = '';

    const today = new Date();

    // 向こう12ヶ月分をループ
    for (let m = 0; m < 12; m++) {
        const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth() + m, 1);
        const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + m + 1, 0);

        const monthCard = document.createElement('div');
        monthCard.className = 'month-card glass-card';

        const monthTitle = document.createElement('h3');
        monthTitle.className = 'month-title';
        monthTitle.textContent = `${firstDayOfMonth.getFullYear()}年 ${firstDayOfMonth.getMonth() + 1}月`;
        monthCard.appendChild(monthTitle);

        const grid = document.createElement('div');
        grid.className = 'calendar-grid';

        // 曜日の見出し
        ['日', '月', '火', '水', '木', '金', '土'].forEach(d => {
            const dayHead = document.createElement('div');
            dayHead.className = 'calendar-day-head';
            dayHead.textContent = d;
            grid.appendChild(dayHead);
        });

        // 空白埋め
        for (let i = 0; i < firstDayOfMonth.getDay(); i++) {
            const empty = document.createElement('div');
            empty.className = 'calendar-day empty';
            grid.appendChild(empty);
        }

        // 日付埋め
        for (let d = 1; d <= lastDayOfMonth.getDate(); d++) {
            const date = new Date(firstDayOfMonth.getFullYear(), firstDayOfMonth.getMonth(), d);
            const tideType = getTideType(date);

            const dayCell = document.createElement('div');
            dayCell.className = `calendar-day tide-${tideType}`;

            if (date.toDateString() === today.toDateString()) {
                dayCell.classList.add('today');
            }

            dayCell.innerHTML = `
                <span class="day-number">${d}</span>
                <span class="day-tide">${tideType.substring(0, 1)}</span>
            `;
            dayCell.title = `${tideType}`;

            grid.appendChild(dayCell);
        }

        monthCard.appendChild(grid);
        container.appendChild(monthCard);
    }
}

/**
 * 位置名を更新
 */
function updateLocationName(name) {
    document.getElementById('location-name').textContent = name;
}

/**
 * 現在日付を更新
 */
function updateCurrentDate() {
    document.getElementById('current-date').textContent = formatDate(new Date());
}

// ===============================================
// メイン処理
// ===============================================

/**
 * すべてのデータを取得して表示を更新
 */
async function loadAllData() {
    showLoading(true);

    try {
        const { lat, lon, name } = state.location;

        // 並行してデータ取得
        const [weatherData, marineData] = await Promise.all([
            fetchWeatherData(lat, lon),
            fetchMarineData(lat, lon).catch(err => {
                console.warn('海洋データの取得に失敗:', err);
                return null;
            })
        ]);

        state.weatherData = weatherData;
        state.marineData = marineData;

        // UI全体を更新（今日の日付で初期表示）
        updateDashboardForDate(0);
        updateWeeklyForecast(weatherData.daily, marineData?.daily);
        updateFavoritesUI();

    } catch (error) {
        console.error('データ取得エラー:', error);
        showError(error.message);
    } finally {
        showLoading(false);
    }
}

/**
 * 現在地を取得
 */
function getCurrentLocation() {
    if (!navigator.geolocation) {
        showError('お使いのブラウザは位置情報に対応していません');
        return;
    }

    showLoading(true);

    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                const name = await reverseGeocode(latitude, longitude);

                state.location = {
                    lat: latitude,
                    lon: longitude,
                    name: name
                };
                resolve();
            },
            (error) => {
                console.error('位置情報エラー:', error);
                showError('位置情報を取得できませんでした。デフォルトの位置を使用します。');
                // デフォルト位置を使用するため、エラーでも解決
                resolve();
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    });
}

/**
 * ローディング表示
 */
function showLoading(show) {
    const overlay = document.getElementById('loading-overlay');
    if (show) {
        overlay.classList.remove('hidden');
    } else {
        overlay.classList.add('hidden');
    }
}

/**
 * エラー表示
 */
function showError(message) {
    const toast = document.getElementById('error-toast');
    const messageEl = document.getElementById('error-message');
    messageEl.textContent = message;
    toast.classList.remove('hidden');

    setTimeout(() => {
        toast.classList.add('hidden');
    }, 5000);
}

// ===============================================
// 初期化
// ===============================================

/**
 * パスワード認証のセットアップ
 */
function setupAuth() {
    const authOverlay = document.getElementById('auth-overlay');
    const appContainer = document.getElementById('app-container');
    const passwordInput = document.getElementById('auth-password');
    const submitBtn = document.getElementById('auth-submit');
    const errorMsg = document.getElementById('auth-error');

    // すでに認証済みかチェック
    if (sessionStorage.getItem('fished_auth') === 'true') {
        authOverlay.classList.add('hidden');
        appContainer.classList.remove('hidden');
        init();
        return;
    }

    const performAuth = () => {
        if (passwordInput.value === APP_PASSWORD) {
            sessionStorage.setItem('fished_auth', 'true');
            authOverlay.classList.add('hidden');
            appContainer.classList.remove('hidden');
            errorMsg.classList.add('hidden');
            init();
        } else {
            errorMsg.classList.remove('hidden');
            passwordInput.value = '';
            passwordInput.focus();
            // 揺れるアニメーション
            const card = document.querySelector('.auth-card');
            card.style.animation = 'none';
            void card.offsetWidth;
            card.style.animation = 'shake 0.4s ease';
        }
    };

    submitBtn.addEventListener('click', performAuth);
    passwordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performAuth();
    });
}

/**
 * 地点検索の実行
 */
async function searchLocation(query) {
    if (!query) return;

    showLoading(true);
    try {
        const response = await fetch(`${CONFIG.geocodingApi}?name=${encodeURIComponent(query)}&count=1&language=ja&format=json`);
        const data = await response.json();

        if (data.results && data.results.length > 0) {
            const result = data.results[0];
            state.location = {
                lat: result.latitude,
                lon: result.longitude,
                name: result.name + (result.admin1 ? `, ${result.admin1}` : '')
            };
            await loadAllData();
        } else {
            showError('地点が見つかりませんでした。別の言葉で試してください。');
        }
    } catch (error) {
        console.error('検索エラー:', error);
        showError('検索中にエラーが発生しました。');
    } finally {
        showLoading(false);
    }
}

/**
 * お気に入り機能の管理
 */
function setupFavorites() {
    // 保存データの読み込み
    const saved = localStorage.getItem('fished_favorites');
    if (saved) {
        state.favorites = JSON.parse(saved);
    }
    updateFavoritesUI();

    // お気に入りトグル
    document.getElementById('fave-toggle-btn').addEventListener('click', toggleFavorite);

    // お気に入り一覧表示
    const listBtn = document.getElementById('fave-list-btn');
    const dropdown = document.getElementById('favorites-dropdown');

    listBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', () => {
        dropdown.classList.add('hidden');
    });

    dropdown.addEventListener('click', (e) => {
        e.stopPropagation();
    });
}

function updateFavoritesUI() {
    const listElement = document.getElementById('favorites-list');
    const toggleBtn = document.getElementById('fave-toggle-btn');

    // 現在の地点がお気に入りかチェック
    const isFave = state.favorites.some(f =>
        f.lat.toFixed(4) === state.location.lat.toFixed(4) &&
        f.lon.toFixed(4) === state.location.lon.toFixed(4)
    );

    if (isFave) {
        toggleBtn.classList.add('active');
    } else {
        toggleBtn.classList.remove('active');
    }

    // リストの描画
    listElement.innerHTML = '';
    if (state.favorites.length === 0) {
        listElement.innerHTML = '<li class="dropdown-empty">お気に入りはまだありません</li>';
        return;
    }

    state.favorites.forEach((fave, index) => {
        const li = document.createElement('li');
        li.className = 'favorite-item';
        li.innerHTML = `
            <span class="fave-name">${fave.name}</span>
            <button class="remove-fave-btn" data-index="${index}" title="削除">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;

        li.addEventListener('click', async () => {
            state.location = { ...fave };
            document.getElementById('favorites-dropdown').classList.add('hidden');
            await loadAllData();
        });

        li.querySelector('.remove-fave-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            state.favorites.splice(index, 1);
            saveFavorites();
            updateFavoritesUI();
        });

        listElement.appendChild(li);
    });
}

function toggleFavorite() {
    const index = state.favorites.findIndex(f =>
        f.lat.toFixed(4) === state.location.lat.toFixed(4) &&
        f.lon.toFixed(4) === state.location.lon.toFixed(4)
    );

    if (index >= 0) {
        state.favorites.splice(index, 1);
    } else {
        if (state.favorites.length >= 10) {
            showError('お気に入りは最大10件までです。');
            return;
        }
        state.favorites.push({ ...state.location });
    }

    saveFavorites();
    updateFavoritesUI();
}

function saveFavorites() {
    localStorage.setItem('fished_favorites', JSON.stringify(state.favorites));
}

// 初期化（認証後に実行）
async function init() {
    // 潮汐チャート初期化
    state.tideChart = new TideChart('tide-chart');

    setupFavorites();

    await getCurrentLocation();
    await loadAllData();
    updateYearlyTideCalendar();

    // イベントリスナー
    document.getElementById('geolocate-btn').addEventListener('click', async () => {
        await getCurrentLocation();
        await loadAllData();
    });

    // 検索イベント
    const searchInput = document.getElementById('location-search-input');
    const searchBtn = document.getElementById('location-search-btn');

    searchBtn.addEventListener('click', () => searchLocation(searchInput.value));
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') searchLocation(searchInput.value);
    });

    // エラーメッセージを閉じるボタン
    document.getElementById('error-close').addEventListener('click', () => {
        document.getElementById('error-toast').classList.add('hidden');
    });
}

// ページ読み込み時に認証から開始
document.addEventListener('DOMContentLoaded', setupAuth);
