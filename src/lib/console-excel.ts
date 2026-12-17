import ExcelJS from 'exceljs';
import type { ReportRow } from './console-types';
export const REPORT_HEADERS=['วันที่','สาขาที่เข้ารับ','ผลิตภัณฑ์นม (กรัม)','ผลิตภัณฑ์เบเกอรี่ (กรัม)','เครื่องดื่ม (กรัม)','ผลิตภัณฑ์จากสัตว์ (กรัม)','ผัก/ผลไม้ (กรัม)','อื่นๆ (กรัม)','กากกาแฟ (กรัม)','รวมจำนวน (ชิ้น)','ผู้รับ','ผู้ส่ง','น้ำหนักรวม (กก.)','น้ำหนักรวม (กรัม)','กลุ่มเปราะบาง (คน)','จำนวนครัวเรือน','ชื่อชุมชน/หมู่บ้าน/ตำบล','หมายเหตุ'];
export function reportCells(r:ReportRow) { return [r.delivery_date,r.branch_name,r.dairy_grams,r.bakery_grams,r.beverage_grams,r.meat_grams,r.produce_grams,r.other_grams,r.coffee_grams,r.total_pieces,r.receiver_names,r.deliverer_name,Number(r.total_weight_kg),r.total_weight_grams,r.vulnerable_people_count,r.households_count,r.community_name,r.note]; }
export async function officialWorkbook(rows:ReportRow[],group:'month'|'district',period:string) {
  const workbook=new ExcelJS.Workbook();workbook.creator='สำนักงานสถิติจังหวัดสระบุรี';
  const groups=new Map<string,ReportRow[]>();
  for(const r of rows) {const key=group==='month'?r.delivery_date.slice(0,7):r.district_name;groups.set(key,[...(groups.get(key)??[]),r]);}
  if(!groups.size)groups.set('ไม่มีข้อมูล',[]);
  const names=new Set<string>();
  for(const [key,data] of groups) {
    let name=key.replace(/[\\/*?:[\]]/g,' ').slice(0,31);let index=1;while(names.has(name))name=`${key.slice(0,25)} (${index++})`;names.add(name);
    const sheet=workbook.addWorksheet(name,{views:[{state:'frozen',ySplit:5,xSplit:2}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:5'}});
    sheet.columns=REPORT_HEADERS.map((_,i)=>({width:i===1?32:i===16?48:[10,11,17].includes(i)?28:17}));
    sheet.mergeCells('A1:R1');sheet.getCell('A1').value='แบบบันทึกข้อมูลโครงการจัดการอาหารส่วนเกิน (Food Surplus) จังหวัดสระบุรี';sheet.getRow(1).height=30;
    sheet.getCell('A1').font={name:'Sarabun',size:16,bold:true,color:{argb:'FFFFFFFF'}};sheet.getCell('A1').fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF065F46'}};
    sheet.mergeCells('A2:R2');sheet.getCell('A2').value=`${key} | ${period} | คน/ครัวเรือนนับครั้งเดียวต่อการส่งมอบ ไม่ใช่จำนวนบุคคลไม่ซ้ำข้ามวัน`;
    for(let col=1;col<=18;col++) {if(col>=3&&col<=9){sheet.getCell(5,col).value=REPORT_HEADERS[col-1];}else{sheet.mergeCells(4,col,5,col);sheet.getCell(4,col).value=REPORT_HEADERS[col-1];}}
    sheet.mergeCells('C4:I4');sheet.getCell('C4').value='ประเภทผลิตภัณฑ์ — น้ำหนักเป็นกรัม';sheet.getRow(4).height=24;sheet.getRow(5).height=45;
    for(let row=4;row<=5;row++)sheet.getRow(row).eachCell({includeEmpty:true},cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD1FAE5'}};cell.font={name:'Sarabun',size:10,bold:true};cell.alignment={vertical:'middle',horizontal:'center',wrapText:true};});
    for(const r of data) {const row=sheet.addRow(reportCells(r));row.height=34;row.eachCell(cell=>{cell.font={name:'Sarabun',size:10};cell.alignment={vertical:'middle',wrapText:true};cell.border={bottom:{style:'hair',color:{argb:'FFE2E8F0'}}};});row.getCell(13).numFmt='0.000';}
    const last=sheet.rowCount;const total=sheet.addRow(['รวม']);
    for(const col of [3,4,5,6,7,8,9,10,13,14,15,16]) {const letter=sheet.getColumn(col).letter;total.getCell(col).value=data.length?{formula:`SUM(${letter}6:${letter}${last})`,result:data.reduce((n,r)=>n+Number(reportCells(r)[col-1]),0)}:0;total.getCell(col).numFmt=col===13?'0.000':'#,##0';}
    total.font={name:'Sarabun',bold:true};total.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFECFDF5'}};
    sheet.autoFilter={from:{row:5,column:1},to:{row:Math.max(5,last),column:18}};
  }
  return workbook.xlsx.writeBuffer();
}
