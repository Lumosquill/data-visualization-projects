import './style.css';
import * as d3 from 'd3';

import worldJson from "./assets/worldmap.json";
import streamDataUrl from "./assets/cleaned_generation_data.csv?url";
import mapStatsUrl from "./assets/bubble_economy.csv?url";
import pcpDataUrl from "./assets/parallel_coords.json?url";
import genderDataUrl from "./assets/gender_age_bar_data.json?url";
import yearlyMapDataUrl from "./assets/country_map_data_yearly.csv?url"; 
import countryGenderAgeDataUrl from "./assets/gender_age_country_interactive.json?url";

// 全局配置
const genOrder = ["Generation Z", "G.I. Generation", "Millennials", "Generation X", "Silent", "Boomers"];
const genNamesCN = {
    "Generation Z": "Z世代",
    "Millennials": "千禧一代",
    "Generation X": "X世代",
    "Boomers": "婴儿潮一代",
    "Silent": "沉默的一代",
    "G.I. Generation": "伟大的一代"
};
const genIntervals = {
    "Generation Z": "2000s+",
    "Millennials": "1981-1996",
    "Generation X": "1965-1980",
    "Boomers": "1946-1964",
    "Silent": "1928-1945",
    "G.I. Generation": "1901-1927"
};
const pcpDims = ['age', 'suicides/100k pop', 'gdp_per_capita ($)', 'HDI for year'];

// 全局状态追踪
let currentYear = 2010;
let containerHeights = {};
let useYearlyData = false; 
let statsMap = new Map(); 
let yearlyMap = new Map(); 
let countryHistoryMap = new Map(); 
let selectedCountry = null; 
let globalFormattedStreamData = [];
let countryGenderAgeData = {}; 
let globalGenderData = []; 

async function init() {
    try {
        if (d3.select("#tooltip-style").empty()) {
            d3.select("head").append("style").attr("id", "tooltip-style").text(`
                .tooltip {
                    position: absolute;
                    padding: 10px;
                    background: rgba(0, 0, 0, 0.9);
                    color: #fff;
                    border: 1px solid #30363d;
                    border-radius: 4px;
                    pointer-events: none;
                    font-size: 12px;
                    z-index: 9999;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.5);
                    line-height: 1.5;
                    min-width: 150px;
                    max-width: 250px;
                }
                .poly-line { transition: stroke 0.2s, opacity 0.2s; }
                .poly-line.fade { opacity: 0.02 !important; stroke: #30363d !important; pointer-events: none; }
                .age-label { cursor: help; font-weight: bold; transition: all 0.2s ease; user-select: none; }
                .main-dashboard-title {
                    text-align: center;
                    color: #e6edf3;
                    font-size: 32px;
                    margin: 20px 0 10px 0;
                    font-weight: 700;
                    letter-spacing: 2px;
                }
                .year-indicator {
                    fill: #ffab70;
                    font-size: 16px;
                    font-weight: bold;
                }
                .chart-container {
                    position: relative;
                    overflow: visible;
                }
                .reset-btn {
                    position: absolute;
                    right: 30px;
                    top: 10px;
                    padding: 6px 12px;
                    background: #58a6ff; 
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 500;
                    transition: background-color 0.2s;
                    z-index: 1000;
                }
                .reset-btn:hover {
                    background: #3d8cff;
                }
                .reset-btn:active {
                    background: #1f6feb; 
                }
                .stream-slice-line {
                    stroke: #ffab70;
                    stroke-width: 1.5px;
                    stroke-dasharray: 4,4;
                    pointer-events: none;
                }
                .map-country { cursor: pointer; transition: fill-opacity 0.3s; }
                .map-country.selected { stroke: #fff !important; stroke-width: 2px !important; filter: drop-shadow(0 0 5px rgba(255,255,255,0.8)); }
                .map-has-selection .map-country:not(.selected) { fill-opacity: 0.3; stroke-opacity: 0.2; }
                .bar-m { fill: #00ffcc; fill-opacity: 0.8; }
                .bar-f { fill: #ff3366; fill-opacity: 0.8; }
                .bar-m:hover, .bar-f:hover { fill-opacity: 1; stroke: #fff; stroke-width: 1; }
            `);
        }

        const [streamData, mapStats, pcpData, genderData, yearlyMapRaw, countryGenderJson] = await Promise.all([
            d3.csv(streamDataUrl),
            d3.csv(mapStatsUrl),
            d3.json(pcpDataUrl),
            d3.json(genderDataUrl),
            d3.csv(yearlyMapDataUrl),
            d3.json(countryGenderAgeDataUrl) 
        ]);

       
        globalGenderData = genderData;
        countryGenderAgeData = countryGenderJson;

        globalFormattedStreamData = streamData.map(d => {
            const obj = { year: +d.year };
            genOrder.forEach(k => {
                obj[k] = (k === "Millennials") ? (+d["Millennials"] || +d["Millenials"] || 0) : (+d[k] || 0);
            });
            return obj;
        }).filter(d => !isNaN(d.year));

        statsMap = new Map(mapStats.map(d => [d.country, +d.suicide_rate]));
        
        yearlyMap = new Map();
        countryHistoryMap = new Map();
        yearlyMapRaw.forEach(d => {
            const val = +d['suicides/100k pop'];
            const year = +d.year;
            yearlyMap.set(`${d.country}_${year}`, val);
            
            
            if (!countryHistoryMap.has(d.country)) countryHistoryMap.set(d.country, []);
            countryHistoryMap.get(d.country).push({ year: year, val: val });
        });

        // 排序各国的年份数据
        countryHistoryMap.forEach(arr => arr.sort((a, b) => a.year - b.year));

        d3.select("#app").html(`
            <div class="chart-section area-gender">
                <h2 class="chart-title" id="gender-title">性别年龄占比 (<span id="year-label-gender">平均</span>)</h2>
                <div id="gender-container" class="chart-container"></div>
            </div>

            <div class="chart-section area-map">
                <h1 class="main-dashboard-title">全球自杀率多维因素分析 (<span id="year-label-map">1985-2015平均</span>)</h1>
                <div id="map-container" class="chart-container"></div>
            </div>

            <div class="chart-section area-line">
                <h2 class="chart-title">年度趋势演变 (点击年份切换 )</h2>
                <div id="area-line-container" class="chart-container"></div>
            </div>

            <div class="chart-section area-stream">
                <h2 class="chart-title">代际流动演变</h2>
                <div id="stream-container" class="chart-container"></div>
            </div>

            <div class="chart-section area-pcp">
                <h2 class="chart-title">多维因素关联</h2>
                <div id="pcp-container" class="chart-container"></div>
            </div>
        `);

        // 在渲染之前固定获取一次初始高度
        containerHeights = {
            'gender-container': d3.select("#gender-container").node().getBoundingClientRect().height || 400,
            'pcp-container': d3.select("#pcp-container").node().getBoundingClientRect().height || 500,
            'area-line-container': d3.select("#area-line-container").node().getBoundingClientRect().height || 300,
            'stream-container': d3.select("#stream-container").node().getBoundingClientRect().height || 400
        };

        createResetButton();
        const renderAll = () => {
            // 使用固定存储的高度值，避免因重绘导致的累加计算
            const genderRect = { 
                width: d3.select("#gender-container").node().getBoundingClientRect().width, 
                height: containerHeights['gender-container'] 
            };
            
            const pcpRect = { 
                width: d3.select("#pcp-container").node().getBoundingClientRect().width, 
                height: containerHeights['pcp-container'] 
            };

            const lineRect = {
                width: d3.select("#area-line-container").node().getBoundingClientRect().width,
                height: containerHeights['area-line-container']
            };

            const streamRect = {
                width: d3.select("#stream-container").node().getBoundingClientRect().width,
                height: containerHeights['stream-container']
            };
            
            // 根据是否选中了国家来决定显示哪个性别年龄图
            if (selectedCountry && countryGenderAgeData[selectedCountry]) {
                renderCountryGenderAge(selectedCountry, genderRect);
            } else {
                renderBackToBack(globalGenderData, currentYear, genderRect);
            }
            
            renderWorldMap(worldJson, currentYear);
            renderTrendArea(globalFormattedStreamData, (year) => {
                currentYear = year;
                useYearlyData = true; 
                d3.select("#year-label-gender").text(currentYear);
                d3.select("#year-label-map").text(currentYear);
                updateResetButton();
                
                
                if (selectedCountry && countryGenderAgeData[selectedCountry]) {
                    renderCountryGenderAge(selectedCountry, genderRect);
                } else {
                    renderBackToBack(globalGenderData, currentYear, genderRect);
                }
                
                renderWorldMap(worldJson, currentYear);
                updateStreamIndicator(globalFormattedStreamData, genOrder);
            });
            renderStreamGraph(globalFormattedStreamData, genOrder);
            renderPCP(pcpData, pcpRect);
        };

        renderAll();
        window.addEventListener('resize', d3.debounce(() => {
         
            containerHeights = {
                'gender-container': d3.select("#gender-container").node().getBoundingClientRect().height,
                'pcp-container': d3.select("#pcp-container").node().getBoundingClientRect().height,
                'area-line-container': d3.select("#area-line-container").node().getBoundingClientRect().height,
                'stream-container': d3.select("#stream-container").node().getBoundingClientRect().height
            };
            renderAll();
        }, 200));
    } catch (err) {
        console.error("Init failed:", err);
    }
}

function createResetButton() {
    const areaLineContainer = d3.select("#area-line-container");
    areaLineContainer.select(".reset-btn").remove();
    if (useYearlyData) {
        const button = areaLineContainer
            .append("button")
            .attr("class", "reset-btn")
            .text("恢复平均数据");
        button.on("click", () => {
            useYearlyData = false;
            d3.select("#year-label-gender").text("平均");
            d3.select("#year-label-map").text("1985-2015平均");
            renderWorldMap(worldJson, currentYear);
            updateStreamIndicator([], genOrder);
            areaLineContainer.select(".reset-btn").remove();
        });
    }
}

function updateResetButton() {
    const areaLineContainer = d3.select("#area-line-container");
    areaLineContainer.select(".reset-btn").remove();
    if (useYearlyData) {
        const button = areaLineContainer
            .append("button")
            .attr("class", "reset-btn")
            .text("恢复平均数据");
        button.on("click", () => {
            useYearlyData = false;
            d3.select("#year-label-gender").text("平均");
            d3.select("#year-label-map").text("1985-2015平均");
            renderWorldMap(worldJson, currentYear);
            updateStreamIndicator([], genOrder);
            areaLineContainer.select(".reset-btn").remove();
        });
    }
}

function renderBackToBack(data, year, containerRect) {
    const container = d3.select("#gender-container");
    const margin = { top: 50, right: 30, bottom: 20, left: 30 };
    const width = containerRect.width - margin.left - margin.right;
    const height = containerRect.height - margin.top - margin.bottom;
    container.select("svg").remove();
    const svg = container.append("svg").attr("width", containerRect.width).attr("height", containerRect.height)
        .append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const centerX = width / 2;
    const ageGroups = ["75+", "55-74", "35-54", "25-34", "15-24", "5-14"];
    const y = d3.scaleBand().domain(ageGroups).range([0, height]).padding(0.4);
    const x = d3.scaleLinear().domain([0, 60]).range([0, centerX - 25]);
    const legend = svg.append("g").attr("transform", `translate(0, -30)`);
    legend.append("rect").attr("x", centerX + 20).attr("width", 10).attr("height", 10).attr("fill", "#00ffcc").attr("rx", 2);
    legend.append("text").attr("x", centerX + 35).attr("y", 9).style("fill", "#8b949e").style("font-size", "10px").text("男性");
    legend.append("rect").attr("x", centerX - 60).attr("width", 10).attr("height", 10).attr("fill", "#ff3366").attr("rx", 2);
    legend.append("text").attr("x", centerX - 45).attr("y", 9).style("fill", "#8b949e").style("font-size", "10px").text("女性");
    let yearData;
    if (useYearlyData) {
        yearData = data.filter(d => d.year === year);
    } else {
        yearData = data.filter(d => d.year >= 1985 && d.year <= 2015);
        const ageSexGroups = {};
        yearData.forEach(d => {
            const ageKey = d.age.split(' ')[0];
            const sex = d.sex;
            const key = `${ageKey}_${sex}`;
            if (!ageSexGroups[key]) {
                ageSexGroups[key] = {
                    count: 0,
                    sum: 0,
                    age: ageKey,
                    sex: sex
                };
            }
            ageSexGroups[key].count++;
            ageSexGroups[key].sum += +d['suicides/100k pop'];
        });
        
        yearData = Object.values(ageSexGroups).map(group => ({
            age: `${group.age} years`,
            sex: group.sex,
            'suicides/100k pop': (group.sum / group.count).toFixed(2)
        }));
    }
    
    const ratioStats = {};
    ageGroups.forEach(age => {
        const m = yearData.find(d => d.sex === 'male' && d.age.startsWith(age))?.['suicides/100k pop'] || 0;
        const f = yearData.find(d => d.sex === 'female' && d.age.startsWith(age))?.['suicides/100k pop'] || 0;
        ratioStats[age] = { male: +m, female: +f, ratio: f > 0 ? (m / f).toFixed(1) : "N/A" };
    });
    svg.selectAll(".age-label").data(ageGroups).join("text")
        .attr("class", "age-label")
        .attr("x", centerX).attr("y", d => y(d) + y.bandwidth()/2 + 4)
        .attr("text-anchor", "middle").style("fill", "#8b949e").style("font-size", "10px")
        .text(d => d)
        .on("mouseover", (e, age) => {
            const s = ratioStats[age];
            d3.select(e.currentTarget).style("fill", "#fff").style("font-size", "12px");
            showTooltip(e, `<strong>年龄段对比: ${age}</strong><br/>男/女比例: <span style="color:#ffab70">${s.ratio} 倍</span>`);
        })
        .on("mousemove", updateTooltipPos)
        .on("mouseout", (e) => {
            d3.select(e.currentTarget).style("fill", "#8b949e").style("font-size", "10px");
            hideTooltip();
        });
    [ {sex: 'male', color: '#00ffcc', class: 'bar-m'}, {sex: 'female', color: '#ff3366', class: 'bar-f'} ].forEach(config => {
        svg.selectAll(`.${config.class}`).data(yearData.filter(d => d.sex === config.sex)).join("rect")
            .attr("class", config.class)
            .attr("x", d => config.sex === 'male' ? centerX + 20 : centerX - 20 - x(+d['suicides/100k pop']))
            .attr("y", d => y(d.age.split(' ')[0]))
            .attr("width", d => x(+d['suicides/100k pop'])).attr("height", y.bandwidth()).attr("fill", config.color).attr("rx", 2).attr("fill-opacity", 0.8)
            .on("mouseover", (e, d) => {
                d3.select(e.currentTarget).attr("fill-opacity", 1).attr("stroke", "#fff").attr("stroke-width", 1);
                const dataType = useYearlyData ? `${currentYear}年` : '平均';
                showTooltip(e, `<strong>${config.sex === 'male' ? '男性' : '女性'} (${d.age.split(' ')[0]})</strong><br/>数据: ${dataType}<br/>率: ${(+d['suicides/100k pop']).toFixed(2)} / 10w`);
            }).on("mousemove", updateTooltipPos).on("mouseout", (e) => {
                d3.select(e.currentTarget).attr("fill-opacity", 0.8).attr("stroke", "none");
                hideTooltip();
            });
    });
}


function renderCountryGenderAge(countryName, containerRect) {
    const container = d3.select("#gender-container");
    const margin = { top: 50, right: 30, bottom: 20, left: 30 };
    const width = containerRect.width - margin.left - margin.right;
    const height = containerRect.height - margin.top - margin.bottom;
    container.select("svg").remove();
    const svg = container.append("svg").attr("width", containerRect.width).attr("height", containerRect.height)
        .append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    
    const centerX = width / 2;
    const ageGroups = ["75+", "55-74", "35-54", "25-34", "15-24", "5-14"];
    const y = d3.scaleBand().domain(ageGroups).range([0, height]).padding(0.4);
    

    const countryData = countryGenderAgeData[countryName];
    if (!countryData) {
        svg.append("text")
            .attr("x", centerX)
            .attr("y", height / 2)
            .attr("text-anchor", "middle")
            .style("fill", "#8b949e")
            .style("font-size", "14px")
            .text(`暂无 ${countryName} 的性别年龄详细数据`);
        return;
    }
    
  
    let maxVal = 0;
    countryData.forEach(d => {
        if (d.year === 0) { 
            const val = +d['suicides/100k pop'];
            if (val > maxVal) maxVal = val;
        }
    });
    
    const x = d3.scaleLinear().domain([0, maxVal * 1.2]).range([0, centerX - 25]);
    

    d3.select("#gender-title").text(`${countryName} - 性别年龄占比（平均）`);
    

    const legend = svg.append("g").attr("transform", `translate(0, -30)`);
    legend.append("rect").attr("x", centerX + 20).attr("width", 10).attr("height", 10).attr("fill", "#00ffcc").attr("rx", 2);
    legend.append("text").attr("x", centerX + 35).attr("y", 9).style("fill", "#8b949e").style("font-size", "10px").text("男性");
    legend.append("rect").attr("x", centerX - 60).attr("width", 10).attr("height", 10).attr("fill", "#ff3366").attr("rx", 2);
    legend.append("text").attr("x", centerX - 45).attr("y", 9).style("fill", "#8b949e").style("font-size", "10px").text("女性");
    

    const ratioStats = {};
    ageGroups.forEach(age => {
        const m = countryData.find(d => d.sex === 'male' && d.year === 0 && d.age.startsWith(age))?.['suicides/100k pop'] || 0;
        const f = countryData.find(d => d.sex === 'female' && d.year === 0 && d.age.startsWith(age))?.['suicides/100k pop'] || 0;
        ratioStats[age] = { male: +m, female: +f, ratio: f > 0 ? (m / f).toFixed(1) : "N/A" };
    });
    
 
    svg.selectAll(".age-label").data(ageGroups).join("text")
        .attr("class", "age-label")
        .attr("x", centerX).attr("y", d => y(d) + y.bandwidth()/2 + 4)
        .attr("text-anchor", "middle").style("fill", "#8b949e").style("font-size", "10px")
        .text(d => d)
        .on("mouseover", (e, age) => {
            const s = ratioStats[age];
            d3.select(e.currentTarget).style("fill", "#fff").style("font-size", "12px");
            showTooltip(e, `<strong>${countryName} - ${age}</strong><br/>男/女比例: <span style="color:#ffab70">${s.ratio} 倍</span>`);
        })
        .on("mousemove", updateTooltipPos)
        .on("mouseout", (e) => {
            d3.select(e.currentTarget).style("fill", "#8b949e").style("font-size", "10px");
            hideTooltip();
        });
    
   
    const maleData = countryData.filter(d => d.sex === 'male' && d.year === 0);
    svg.selectAll(".bar-m").data(maleData).join("rect")
        .attr("class", "bar-m")
        .attr("x", centerX + 20)
        .attr("y", d => y(d.age.split(' ')[0]))
        .attr("width", d => x(+d['suicides/100k pop']))
        .attr("height", y.bandwidth())
        .attr("rx", 2)
        .attr("fill-opacity", 0.8)
        .on("mouseover", (e, d) => {
            d3.select(e.currentTarget).attr("fill-opacity", 1).attr("stroke", "#fff").attr("stroke-width", 1);
            showTooltip(e, `<strong>${countryName} - 男性 (${d.age.split(' ')[0]})</strong><br/>平均自杀率: ${(+d['suicides/100k pop']).toFixed(2)} / 10w`);
        })
        .on("mousemove", updateTooltipPos)
        .on("mouseout", (e) => {
            d3.select(e.currentTarget).attr("fill-opacity", 0.8).attr("stroke", "none");
            hideTooltip();
        });
    

    const femaleData = countryData.filter(d => d.sex === 'female' && d.year === 0);
    svg.selectAll(".bar-f").data(femaleData).join("rect")
        .attr("class", "bar-f")
        .attr("x", d => centerX - 20 - x(+d['suicides/100k pop']))
        .attr("y", d => y(d.age.split(' ')[0]))
        .attr("width", d => x(+d['suicides/100k pop']))
        .attr("height", y.bandwidth())
        .attr("rx", 2)
        .attr("fill-opacity", 0.8)
        .on("mouseover", (e, d) => {
            d3.select(e.currentTarget).attr("fill-opacity", 1).attr("stroke", "#fff").attr("stroke-width", 1);
            showTooltip(e, `<strong>${countryName} - 女性 (${d.age.split(' ')[0]})</strong><br/>平均自杀率: ${(+d['suicides/100k pop']).toFixed(2)} / 10w`);
        })
        .on("mousemove", updateTooltipPos)
        .on("mouseout", (e) => {
            d3.select(e.currentTarget).attr("fill-opacity", 0.8).attr("stroke", "none");
            hideTooltip();
        });
}

function renderStreamGraph(data, keys) {
    const container = d3.select("#stream-container");
    const rect = container.node().getBoundingClientRect();
    const margin = { top: 20, right: 180, bottom: 30, left: 30 };
    const width = rect.width - margin.left - margin.right;
    const height = (containerHeights['stream-container'] || rect.height) - margin.top - margin.bottom;

    container.select("svg").remove();
    const svg = container.append("svg").attr("width", rect.width).attr("height", containerHeights['stream-container'] || rect.height)
        .append("g").attr("class", "main-g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain(d3.extent(data, d => d.year)).range([0, width]);
    const stack = d3.stack().keys(keys).offset(d3.stackOffsetSilhouette);
    const series = stack(data);
    const y = d3.scaleLinear()
        .domain([d3.min(series, d => d3.min(d, d => d[0])), d3.max(series, d => d3.max(d, d => d[1]))])
        .range([height, 0]);

    const color = d3.scaleOrdinal().domain(keys)
        .range(["#008080", "#4b0082", "#ff0077", "#00ff95", "#ffcc00", "#ff6600"]);

    svg.selectAll(".layer").data(series).join("path")
        .attr("class", "layer")
        .attr("fill", d => color(d.key)).attr("fill-opacity", 0.8)
        .attr("d", d3.area().x(d => x(d.data.year)).y0(d => y(d[0])).y1(d => y(d[1])).curve(d3.curveBasis))
        .on("mouseover", (e, d) => {
            const interval = genIntervals[d.key] || "未知";
            showTooltip(e, `<strong>${d.key} (${genNamesCN[d.key]})</strong><br/>出生年份: ${interval}`);
            d3.select(e.currentTarget).attr("fill-opacity", 1);
        }).on("mousemove", updateTooltipPos).on("mouseout", (e) => {
            hideTooltip();
            d3.select(e.currentTarget).attr("fill-opacity", 0.8);
        });

    const xAxis = d3.axisBottom(x).tickValues([1985, 1990, 1995, 2000, 2005, 2010, 2015]).tickFormat(d3.format("d"));
    svg.append("g").attr("transform", `translate(0,${height})`).call(xAxis).style("color", "#8b949e");

    const legend = svg.append("g").attr("transform", `translate(${width + 20}, 10)`);
    keys.forEach((key, i) => {
        const item = legend.append("g").attr("transform", `translate(0, ${i * 22})`);
        item.append("rect").attr("width", 12).attr("height", 12).attr("fill", color(key)).attr("rx", 2);
        item.append("text").attr("x", 18).attr("y", 11).style("fill", "#8b949e").style("font-size", "11px").text(`${key} (${genNamesCN[key]})`);
    });

    updateStreamIndicator(data, keys);
}

function updateStreamIndicator(data, keys) {
    const container = d3.select("#stream-container");
    const svg = container.select(".main-g");
    if (svg.empty()) return;

    const rect = container.node().getBoundingClientRect();
    const margin = { top: 20, right: 180, bottom: 30, left: 30 };
    const width = rect.width - margin.left - margin.right;
    const height = (containerHeights['stream-container'] || rect.height) - margin.top - margin.bottom;

    const x = d3.scaleLinear().domain(d3.extent(data, d => d.year)).range([0, width]);
    const stack = d3.stack().keys(keys).offset(d3.stackOffsetSilhouette);
    const series = stack(data);

    svg.selectAll(".stream-indicator-group").remove();
    
    if (useYearlyData && data.length > 0) {
        const indicatorG = svg.append("g").attr("class", "stream-indicator-group");
        const targetYearData = series[0].find(d => d.data.year === currentYear);
        if (!targetYearData) return;
        const xPos = x(currentYear);
        indicatorG.append("line")
            .attr("class", "stream-slice-line")
            .attr("x1", xPos).attr("x2", xPos)
            .attr("y1", 0).attr("y2", height);
    }
}

function renderWorldMap(world, year) {
    const container = d3.select("#map-container");
    const rect = container.node().getBoundingClientRect();
    container.select("svg").remove();
    const svg = container.append("svg").attr("width", rect.width).attr("height", rect.height);
    
    svg.classed("map-has-selection", !!selectedCountry);

    const stops = [
        { offset: "0%", color: "#deebf7" },
        { offset: "20%", color: "#9ecae1" },
        { offset: "40%", color: "#4292c6" },
        { offset: "60%", color: "#2171b5" },
        { offset: "80%", color: "#084594" },
        { offset: "100%", color: "#08306b" }
    ];
    const defs = svg.append("defs");
    const linearGradient = defs.append("linearGradient").attr("id", "map-gradient")
        .attr("x1", "0%").attr("y1", "0%").attr("x2", "100%").attr("y2", "0%");
    stops.forEach(s => linearGradient.append("stop").attr("offset", s.offset).attr("stop-color", s.color));
    const projection = d3.geoMercator().scale(rect.width / 5.2).translate([rect.width / 2, rect.height / 1.5]);
    const path = d3.geoPath().projection(projection);
    const colorScale = d3.scaleLinear().domain([0, 5, 10, 15, 20, 35]).range(stops.map(s => s.color));
    
    // 先加载PCP数据以检查哪些国家有数据
    let countriesWithPCPData = new Set();
    d3.json(pcpDataUrl).then(pcpData => {
    
        pcpData.forEach(d => {
            if (d.country) {
                countriesWithPCPData.add(d.country);
            }
        });
        
       
        renderMapWithTooltips();
    }).catch(err => {
        console.error("Failed to load PCP data for tooltip filtering:", err);
        renderMapWithTooltips(); 
    });
    
    function renderMapWithTooltips() {
        svg.append("g").selectAll("path")
            .data(world.features.filter(d => d.properties.name !== "Antarctica"))
            .join("path")
            .attr("class", d => {
               
                const hasPCPData = countriesWithPCPData.has(d.properties.name);
                let className = 'map-country';
                if (hasPCPData && selectedCountry === d.properties.name) {
                    className += ' selected';
                }
                return className;
            })
            .attr("d", path)
            .attr("fill", d => {
                const countryName = d.properties.name;
                let val;
                if (useYearlyData) {
                    val = yearlyMap.get(`${countryName}_${year}`) ?? statsMap.get(countryName);
                } else {
                    val = statsMap.get(countryName);
                }
                return val !== undefined ? colorScale(val) : "#1a1a1b";
            })
            .attr("stroke", "#0d1117")
            .attr("stroke-width", 0.6)
            .on("mouseover", (event, d) => {
                const countryName = d.properties.name;
                const hasPCPData = countriesWithPCPData.has(countryName);
                let val, dataSource;
                
                if (useYearlyData) {
                    val = yearlyMap.get(`${countryName}_${year}`) ?? statsMap.get(countryName);
                    dataSource = yearlyMap.has(`${countryName}_${year}`) ? `${year}年` : '平均数据';
                } else {
                    val = statsMap.get(countryName);
                    dataSource = '1985-2015平均';
                }
                
                
                if (countryName !== selectedCountry) {
                    d3.select(event.currentTarget).attr("stroke", "#fff").attr("stroke-width", 1.2).raise();
                }
                
               
                let actionText = '';
                if (hasPCPData) {
                    actionText = '<br/><small>点击以查看该国数据</small>';
                }
             
                
                showTooltip(event, `<strong>${countryName}</strong><br/>数据来源: ${dataSource}<br/>率: ${val ? val.toFixed(2) : '无数据'} / 10w${actionText}`);
            })
            .on("mousemove", updateTooltipPos)
            .on("mouseout", (event, d) => {
                const countryName = d.properties.name;
                const hasPCPData = countriesWithPCPData.has(countryName);
                
               
                if (countryName !== selectedCountry) {
                    d3.select(event.currentTarget).attr("stroke", "#0d1117").attr("stroke-width", 0.6);
                }
                hideTooltip();
            })
            .on("click", (event, d) => {
                const countryName = d.properties.name;
                const hasPCPData = countriesWithPCPData.has(countryName);
                
               
                if (hasPCPData) {
                    const wasSelected = selectedCountry === countryName;
                    selectedCountry = wasSelected ? null : countryName;
                    
                    // 点击国家时重置年份为平均状态
                    if (selectedCountry && !wasSelected) {
                        // 重置年份相关状态
                        currentYear = 2010; // 重置为默认年份
                        useYearlyData = false; // 切换到平均数据模式
                        
                        // 更新界面显示
                        d3.select("#year-label-gender").text("平均");
                        d3.select("#year-label-map").text("1985-2015平均");
                        
                        // 移除重置按钮（
                        d3.select("#area-line-container").select(".reset-btn").remove();
                    }
                    

                    renderWorldMap(world, year);
                    
                    const pcpRect = { 
                        width: d3.select("#pcp-container").node().getBoundingClientRect().width, 
                        height: containerHeights['pcp-container'] 
                    };


                    d3.json(pcpDataUrl).then(data => {
                       
                        const genderRect = { 
                            width: d3.select("#gender-container").node().getBoundingClientRect().width, 
                            height: containerHeights['gender-container'] 
                        };
                        
                  
                        if (selectedCountry && countryGenderAgeData[selectedCountry]) {
                            renderCountryGenderAge(selectedCountry, genderRect);
                        } else {
                            
                            d3.select("#gender-title").text("性别年龄占比 (<span id=\"year-label-gender\">平均</span>)");
                            renderBackToBack(globalGenderData, currentYear, genderRect);
                        }
                        
        
                        renderPCP(data, pcpRect);
                        
                      
                        renderTrendArea(globalFormattedStreamData, (newYear) => {
                       
                            currentYear = newYear;
                            useYearlyData = true; 
                            d3.select("#year-label-gender").text(currentYear);
                            d3.select("#year-label-map").text(currentYear);
                            updateResetButton();
                            
                    
                            const updatedGenderRect = { 
                                width: d3.select("#gender-container").node().getBoundingClientRect().width, 
                                height: containerHeights['gender-container'] 
                            };
                            
                            
                            if (selectedCountry && countryGenderAgeData[selectedCountry]) {
                                renderCountryGenderAge(selectedCountry, updatedGenderRect);
                            } else {
                                renderBackToBack(globalGenderData, currentYear, updatedGenderRect);
                            }
                            
                            renderWorldMap(worldJson, currentYear);
                            updateStreamIndicator(globalFormattedStreamData, genOrder);
                        });
                    });
                }
            });

        const legendWidth = 200, legendHeight = 10, legendX = (rect.width - legendWidth) / 2, legendY = rect.height - 40;
        const legendG = svg.append("g").attr("transform", `translate(${legendX}, ${legendY})`);
        legendG.append("rect").attr("width", legendWidth).attr("height", legendHeight).style("fill", "url(#map-gradient)");
        const legendScale = d3.scaleLinear().domain([0, 35]).range([0, legendWidth]);
        const legendAxis = d3.axisBottom(legendScale).tickValues([0, 5, 10, 15, 20, 30]).tickSize(legendHeight + 2).tickFormat(d => d);
        legendG.append("g").attr("class", "map-legend-axis").call(legendAxis).style("color", "#8b949e").style("font-size", "9px").select(".domain").remove();
        legendG.append("text").attr("x", legendWidth / 2).attr("y", -8).attr("text-anchor", "middle").style("fill", "#8b949e").style("font-size", "10px").text("自杀率比例尺 (每10万人)");
    }
}

function renderPCP(data, containerRect) {
    const container = d3.select("#pcp-container");
    const margin = { top: 40, right: 60, bottom: 40, left: 60 };
    const width = containerRect.width - margin.left - margin.right;
    const height = containerRect.height - margin.top - margin.bottom;
    container.select("svg").remove();
    const svg = container.append("svg").attr("width", containerRect.width).attr("height", containerRect.height)
        .append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    
    const y = {};
    pcpDims.forEach(d => {
        y[d] = (d === 'age') 
            ? d3.scalePoint().domain(["5-14 years", "15-24 years", "25-34 years", "35-54 years", "55-74 years", "75+ years"]).range([height, 0]) 
            : d3.scaleLinear().domain(d3.extent(data, v => +v[d])).range([height, 0]);
    });
    const x = d3.scalePoint().range([0, width]).domain(pcpDims);
    const lineGenerator = d3.line();
    
    const lines = svg.append("g").selectAll(".poly-line")
        .data(data.slice(0, 1000))
        .join("path")
        .attr("class", d => {
            const isFaded = selectedCountry && d.country !== selectedCountry;
            return `poly-line ${isFaded ? 'fade' : ''}`;
        })
        .attr("d", d => lineGenerator(pcpDims.map(p => [x(p), y[p](d[p])])))
        .attr("fill", "none")
        .attr("stroke", d => d.country === selectedCountry ? "#ff4444" : "#58a6ff")
        .attr("stroke-width", d => d.country === selectedCountry ? 2 : 1)
        .attr("opacity", d => d.country === selectedCountry ? 1 : 0.15)
        .on("mouseover", function(e, d) {
            if (selectedCountry && d.country !== selectedCountry) return;
            d3.select(this).attr("stroke", "#ff4444").attr("stroke-width", 2.5).attr("opacity", 1).raise();
            showTooltip(e, `<strong>${d.country}</strong><br/>年龄段: ${d.age}<br/>自杀率: ${(+d['suicides/100k pop']).toFixed(2)} / 10w`);
        }).on("mousemove", updateTooltipPos).on("mouseout", function(e, d) {
            if (selectedCountry && d.country !== selectedCountry) return;
            const isSelected = d.country === selectedCountry;
            d3.select(this)
                .attr("stroke", isSelected ? "#ff4444" : "#58a6ff")
                .attr("stroke-width", isSelected ? 2 : 1)
                .attr("opacity", isSelected ? 1 : 0.15);
            hideTooltip();
        });

    const g = svg.selectAll(".axis").data(pcpDims).join("g").attr("transform", d => `translate(${x(d)})`);
    g.each(function(d) { d3.select(this).call(d3.axisLeft(y[d]).ticks(5)); });
    g.append("text").attr("y", -15).style("text-anchor", "middle").style("fill", "#58a6ff").style("font-size", "11px").text(d => d === 'suicides/100k pop' ? "Suicide / 10w" : d.split(' ')[0]);
    
    const brush = d3.brushY().extent([[-10, 0], [10, height]]).on("brush end", (event, dim) => {
        const sel = event.selection;
        lines.classed("fade", d => {
            if (selectedCountry && d.country !== selectedCountry) return true;
            if (!sel) return false;
            const val = d[dim];
            const pos = y[dim](val);
            return pos < sel[0] || pos > sel[1];
        });
    });
    g.append("g").attr("class", "brush").each(function(d) { d3.select(this).call(brush); });
}

function renderTrendArea(data, onYearChange) {
    const container = d3.select("#area-line-container");
    const rect = container.node().getBoundingClientRect();
    const margin = { top: 30, right: 60, bottom: 40, left: 60 }; 
    const width = rect.width - margin.left - margin.right;
    const height = (containerHeights['area-line-container'] || rect.height) - margin.top - margin.bottom;
    container.select("svg").remove();
    const svg = container.append("svg").attr("width", rect.width).attr("height", containerHeights['area-line-container'] || rect.height)
        .append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    
    const plotData = data.map(d => ({ year: +d.year, val: genOrder.reduce((sum, gen) => sum + (d[gen] || 0), 0) }))
        .filter(d => d.year >= 1985 && d.year <= 2015).sort((a, b) => a.year - b.year);
    
    const x = d3.scaleLinear().domain(d3.extent(plotData, d => d.year)).range([0, width]);
    const yGlobal = d3.scaleLinear().domain([0, d3.max(plotData, d => d.val) * 1.1]).range([height, 0]);

   
    svg.append("path").datum(plotData).attr("fill", "#58a6ff").attr("fill-opacity", 0.1)
        .attr("d", d3.area().x(d => x(d.year)).y0(height).y1(d => yGlobal(d.val)).curve(d3.curveMonotoneX));
    svg.append("path").datum(plotData).attr("fill", "none").attr("stroke", "#58a6ff").attr("stroke-width", 2.5)
        .attr("d", d3.line().x(d => x(d.year)).y(d => yGlobal(d.val)).curve(d3.curveMonotoneX));

    
    if (selectedCountry && countryHistoryMap.has(selectedCountry)) {
        const countryData = countryHistoryMap.get(selectedCountry);
        const yCountry = d3.scaleLinear().domain([0, d3.max(countryData, d => d.val) * 1.2]).range([height, 0]);
        
        
        svg.append("path").datum(countryData).attr("fill", "none").attr("stroke", "#ff4444").attr("stroke-width", 3)
            .attr("d", d3.line().x(d => x(d.year)).y(d => yCountry(d.val)).curve(d3.curveMonotoneX));

        const yAxisRight = d3.axisRight(yCountry).ticks(5);
        svg.append("g").attr("transform", `translate(${width}, 0)`).call(yAxisRight).style("color", "#ff4444");
        svg.append("text").attr("x", width).attr("y", -10).attr("text-anchor", "end").style("fill", "#ff4444").style("font-size", "11px").text(`${selectedCountry} 自杀率 (/10w)`);
    }

    const focus = svg.append("circle").attr("r", 4).attr("fill", "#fff").attr("stroke", "#ffab70").attr("stroke-width", 2).style("display", "none");
    

    const interactionRect = svg.append("rect")
        .attr("width", width)
        .attr("height", height)
        .attr("fill", "transparent")
        .style("cursor", "pointer")
        .on("mousemove", function(e) {
            const mouseX = d3.pointer(e)[0];
            const year = Math.round(x.invert(mouseX));
            const d = plotData.find(item => item.year === year);
            if (d) {
                focus.attr("cx", x(d.year)).attr("cy", yGlobal(d.val)).style("display", null);
                
                let tooltipContent = `<strong>${d.year}年 全球总计</strong><br/>人数: ${(d.val).toLocaleString()} 人`;
                if (selectedCountry) {
                    const cData = countryHistoryMap.get(selectedCountry).find(item => item.year === year);
                    if (cData) tooltipContent += `<br/><span style="color:#ff4444">${selectedCountry}率: ${cData.val.toFixed(2)} / 10w</span>`;
                }
                
                
                if (!selectedCountry) {
                    tooltipContent += `<br/><small>点击切换全图数据</small>`;
                } else {
                    tooltipContent += `<br/><small>已选中${selectedCountry}，点击全球趋势线无效</small>`;
                }
                showTooltip(e, tooltipContent);
            }
        })
        .on("mouseout", () => { 
            focus.style("display", "none"); 
            hideTooltip(); 
        });

    // 只在没有选中国家时启用点击切换年份功能
    if (!selectedCountry) {
        interactionRect.on("click", function(e) {
            const mouseX = d3.pointer(e)[0];
            const year = Math.round(x.invert(mouseX));
            if (year >= 1985 && year <= 2015) onYearChange(year);
        });
    } else {
        // 有选中国家时，移除点击事件或设置为空函数
        interactionRect.on("click", null);
    }

    svg.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x).tickFormat(d3.format("d")).tickValues([1985, 1995, 2005, 2015])).style("color", "#8b949e");
    svg.append("g").call(d3.axisLeft(yGlobal).ticks(6).tickFormat(d => d/1000 + "k")).style("color", "#8b949e");
    svg.append("text").attr("x", 0).attr("y", -10).style("fill", "#8b949e").style("font-size", "11px").style("font-weight", "600").text("全球总自杀人数 (千人)");
}

function showTooltip(event, content) {
    let tip = d3.select(".tooltip");
    if (tip.empty()) tip = d3.select("body").append("div").attr("class", "tooltip");
    tip.style("display", "block").style("opacity", 1).html(content);
    updateTooltipPos(event);
}
function updateTooltipPos(event) {
    const tooltip = d3.select(".tooltip");
    if (tooltip.empty()) return;
    const tipWidth = tooltip.node().offsetWidth || 150;
    const tipHeight = tooltip.node().offsetHeight || 50;
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;
    let left = event.pageX + 15;
    let top = event.pageY - 20;
    if (left + tipWidth > windowWidth - 10) left = event.pageX - tipWidth - 15;
    if (top + tipHeight > windowHeight - 10) top = event.pageY - tipHeight - 10;
    tooltip.style("left", left + "px").style("top", top + "px");
}
function hideTooltip() { d3.select(".tooltip").style("opacity", 0).style("display", "none"); }
init();