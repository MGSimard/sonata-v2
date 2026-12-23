/** Made by tools/webgl/shaders.ts. */
declare module "virtual:webgl-shaders" {
  export interface Shader {
    /** Which of `texts` it is. Different shaders can come out the same. */
    text: number
    /** Its name, group and binding, then the group and binding of its sampler. */
    pictures: (string | number)[][]
    blocks: (string | number)[][]
    /** Whether its alpha is the share of the pixel that it covers. */
    covering?: boolean
  }
  export const parts: string[]
  /** Each a list of `parts`. */
  export const texts: number[][]
  export const shaders: Record<string, Shader>
}
