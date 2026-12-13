/**
 * Global test setup to prevent NG0205 "Injector has already been destroyed"
 * caused by Angular CDK _CdkPrivateStyleLoader leaking overlay references
 * between test suites.
 */
afterEach(() => {
  // Clean up any lingering overlay containers from Material dialogs/snackbars
  const overlayContainers = document.querySelectorAll('.cdk-overlay-container');
  overlayContainers.forEach(el => el.innerHTML = '');
});
