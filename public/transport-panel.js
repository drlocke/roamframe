/** Editor controls: transport. See `editor` in app.js for what a panel can use. */
export function transportPanel(editor) {
  void editor;
  return {
    /** After every change of the journey, its settings or the selection. */
    render() {},
    /** After the editor of the selected day was drawn into `host`. */
    renderDay(host, day) {
      (void host, day);
    },
    /** The journey is being removed from this tab. */
    clear() {},
  };
}
