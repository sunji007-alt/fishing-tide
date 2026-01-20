/**
 * FishingTide - 潮汐チャート描画モジュール
 * Canvas APIを使用して潮汐グラフを描画
 */

class TideChart {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.padding = { top: 20, right: 20, bottom: 30, left: 45 };
        
        // レスポンシブ対応
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }
    
    resizeCanvas() {
        const container = this.canvas.parentElement;
        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();
        
        this.canvas.width = rect.width * dpr;
        this.canvas.height = 150 * dpr;
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = '150px';
        
        this.ctx.scale(dpr, dpr);
        this.width = rect.width;
        this.height = 150;
    }
    
    /**
     * 潮汐データを描画
     * @param {Array} data - 時間ごとの潮位データ [{hour: 0, height: 150}, ...]
     * @param {number} currentHour - 現在時刻（ハイライト用）
     */
    draw(data, currentHour = new Date().getHours()) {
        this.resizeCanvas();
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        if (!data || data.length === 0) {
            this.drawNoData();
            return;
        }
        
        const chartWidth = this.width - this.padding.left - this.padding.right;
        const chartHeight = this.height - this.padding.top - this.padding.bottom;
        
        // データ範囲を計算
        const heights = data.map(d => d.height);
        const minHeight = Math.min(...heights);
        const maxHeight = Math.max(...heights);
        const range = maxHeight - minHeight || 1;
        
        // グリッドとラベル描画
        this.drawGrid(chartWidth, chartHeight, minHeight, maxHeight);
        
        // グラデーション背景を描画
        this.drawGradientFill(data, chartWidth, chartHeight, minHeight, range);
        
        // 潮汐曲線を描画
        this.drawCurve(data, chartWidth, chartHeight, minHeight, range);
        
        // 現在時刻マーカー
        this.drawCurrentMarker(currentHour, chartWidth, chartHeight, data, minHeight, range);
        
        // 満潮・干潮ポイント
        this.drawExtremePoints(data, chartWidth, chartHeight, minHeight, range);
    }
    
    drawNoData() {
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.font = '14px "Noto Sans JP", sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('データがありません', this.width / 2, this.height / 2);
    }
    
    drawGrid(chartWidth, chartHeight, minHeight, maxHeight) {
        const ctx = this.ctx;
        
        // 時間軸ラベル
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '11px "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        
        for (let h = 0; h <= 24; h += 6) {
            const x = this.padding.left + (h / 24) * chartWidth;
            ctx.fillText(`${h}時`, x, this.height - 8);
            
            // 縦線
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, this.padding.top);
            ctx.lineTo(x, this.height - this.padding.bottom);
            ctx.stroke();
        }
        
        // 潮位軸ラベル
        ctx.textAlign = 'right';
        const steps = 3;
        for (let i = 0; i <= steps; i++) {
            const value = minHeight + (maxHeight - minHeight) * (i / steps);
            const y = this.height - this.padding.bottom - (i / steps) * chartHeight;
            ctx.fillText(`${Math.round(value)}`, this.padding.left - 8, y + 4);
            
            // 横線
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.beginPath();
            ctx.moveTo(this.padding.left, y);
            ctx.lineTo(this.width - this.padding.right, y);
            ctx.stroke();
        }
    }
    
    drawGradientFill(data, chartWidth, chartHeight, minHeight, range) {
        const ctx = this.ctx;
        
        // グラデーション作成
        const gradient = ctx.createLinearGradient(0, this.padding.top, 0, this.height - this.padding.bottom);
        gradient.addColorStop(0, 'rgba(0, 212, 255, 0.3)');
        gradient.addColorStop(1, 'rgba(0, 119, 182, 0.05)');
        
        ctx.beginPath();
        ctx.moveTo(this.padding.left, this.height - this.padding.bottom);
        
        // スプライン補間でなめらかな曲線
        for (let i = 0; i < data.length; i++) {
            const x = this.padding.left + (data[i].hour / 24) * chartWidth;
            const y = this.height - this.padding.bottom - ((data[i].height - minHeight) / range) * chartHeight;
            
            if (i === 0) {
                ctx.lineTo(x, y);
            } else {
                const prevX = this.padding.left + (data[i - 1].hour / 24) * chartWidth;
                const prevY = this.height - this.padding.bottom - ((data[i - 1].height - minHeight) / range) * chartHeight;
                const cpX = (prevX + x) / 2;
                ctx.quadraticCurveTo(prevX, prevY, cpX, (prevY + y) / 2);
                if (i === data.length - 1) {
                    ctx.quadraticCurveTo(cpX, (prevY + y) / 2, x, y);
                }
            }
        }
        
        ctx.lineTo(this.width - this.padding.right, this.height - this.padding.bottom);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
    }
    
    drawCurve(data, chartWidth, chartHeight, minHeight, range) {
        const ctx = this.ctx;
        
        // グラデーションストローク
        const gradient = ctx.createLinearGradient(this.padding.left, 0, this.width - this.padding.right, 0);
        gradient.addColorStop(0, '#00d4ff');
        gradient.addColorStop(0.5, '#7b61ff');
        gradient.addColorStop(1, '#00d4ff');
        
        ctx.beginPath();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        for (let i = 0; i < data.length; i++) {
            const x = this.padding.left + (data[i].hour / 24) * chartWidth;
            const y = this.height - this.padding.bottom - ((data[i].height - minHeight) / range) * chartHeight;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                const prevX = this.padding.left + (data[i - 1].hour / 24) * chartWidth;
                const prevY = this.height - this.padding.bottom - ((data[i - 1].height - minHeight) / range) * chartHeight;
                const cpX = (prevX + x) / 2;
                ctx.quadraticCurveTo(prevX, prevY, cpX, (prevY + y) / 2);
                if (i === data.length - 1) {
                    ctx.quadraticCurveTo(cpX, (prevY + y) / 2, x, y);
                }
            }
        }
        
        ctx.stroke();
    }
    
    drawCurrentMarker(currentHour, chartWidth, chartHeight, data, minHeight, range) {
        const ctx = this.ctx;
        const x = this.padding.left + (currentHour / 24) * chartWidth;
        
        // 現在の潮位を補間で計算
        let currentHeight = minHeight;
        for (let i = 0; i < data.length - 1; i++) {
            if (data[i].hour <= currentHour && data[i + 1].hour > currentHour) {
                const t = (currentHour - data[i].hour) / (data[i + 1].hour - data[i].hour);
                currentHeight = data[i].height + t * (data[i + 1].height - data[i].height);
                break;
            }
        }
        const y = this.height - this.padding.bottom - ((currentHeight - minHeight) / range) * chartHeight;
        
        // 縦線
        ctx.strokeStyle = 'rgba(255, 171, 0, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(x, this.padding.top);
        ctx.lineTo(x, this.height - this.padding.bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // ポイント
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffab00';
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    
    drawExtremePoints(data, chartWidth, chartHeight, minHeight, range) {
        const ctx = this.ctx;
        
        // 極値を見つける
        const extremes = [];
        for (let i = 1; i < data.length - 1; i++) {
            const prev = data[i - 1].height;
            const curr = data[i].height;
            const next = data[i + 1].height;
            
            if (curr > prev && curr > next) {
                extremes.push({ ...data[i], type: 'high' });
            } else if (curr < prev && curr < next) {
                extremes.push({ ...data[i], type: 'low' });
            }
        }
        
        extremes.forEach(point => {
            const x = this.padding.left + (point.hour / 24) * chartWidth;
            const y = this.height - this.padding.bottom - ((point.height - minHeight) / range) * chartHeight;
            
            // ポイント描画
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fillStyle = point.type === 'high' ? '#00d4ff' : '#7b61ff';
            ctx.fill();
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }
}

// グローバルにエクスポート
window.TideChart = TideChart;
