/** 화면을 막는 창이 떠 있는가. 그동안의 키와 초점은 창의 것이다 */
export const modalOpen = (): boolean => document.querySelector('dialog[open]') !== null
