// Homework/Hw_4/web/src/css.d.ts — CSS Modules are an object of class names
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
