// Exercise/Ex_0/src/css.d.ts — CSS Modules are an object of class names
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
