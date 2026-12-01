export type Material = {id:string;name:string;category:string;unit:string;qty:number;min:number;cost:number;supplier:string;sku:string};
export type Product = {id:string;name:string;sku:string;price:number;stock:number;labour:number;recipe:{materialId:string;qty:number}[]};
export type SaleLine = {productId:string;name:string;qty:number;price:number};
export type Sale = {id:string;date:string;receipt:string;customer:string;payment:string;discount:number;lines:SaleLine[];total:number;cost:number};
export type Customer = {id:string;name:string;email:string;phone:string;notes:string};
export type Expense = {id:string;date:string;category:string;description:string;amount:number};
export type Batch = {id:string;date:string;product:string;qty:number;cost:number};
export type AppData = {materials:Material[];products:Product[];sales:Sale[];customers:Customer[];expenses:Expense[];batches:Batch[]};
