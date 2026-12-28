import {
  ButtonItem,
  ConfirmModal,
  DialogButton,
  Focusable,
  GamepadButton,
  ModalRoot,
  Menu,
  MenuItem,
  Navigation,
  PanelSection,
  PanelSectionRow,
  ProgressBarWithInfo,
  Router,
  SteamSpinner,
  DropdownItem,
  SliderField,
  Tabs,
  TextField,
  ToggleField,
  quickAccessControlsClasses,
  showModal,
  showContextMenu,
  staticClasses,
} from "@decky/ui";
import * as DeckyUiNS from "@decky/ui";
import {
  FileSelectionType,
  callable as deckyCallable,
  openFilePicker,
  routerHook,
  toaster,
} from "@decky/api";
import { type JSX, createContext, memo, startTransition, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FaCloudDownloadAlt, FaTrashAlt } from "react-icons/fa";

// All 0.6 commands are dispatched to the isolated service instance.
const callable: typeof deckyCallable = (name: string) => deckyCallable("classic_" + name);

type ApiStatus = "success" | "error";
type BaiduOpenapiDraftState = {
  appKey: string;
  secretKey: string;
  authCode: string;
};

let baiduOpenapiDraftStore: BaiduOpenapiDraftState = {
  appKey: "",
  secretKey: "",
  authCode: "",
};

const baiduOpenapiDraftListeners = new Set<() => void>();

function getBaiduOpenapiDraftStoreSnapshot(): BaiduOpenapiDraftState {
  return baiduOpenapiDraftStore;
}

function subscribeBaiduOpenapiDraftStore(listener: () => void): () => void {
  baiduOpenapiDraftListeners.add(listener);
  return () => {
    baiduOpenapiDraftListeners.delete(listener);
  };
}

function updateBaiduOpenapiDraftStore(patch: Partial<BaiduOpenapiDraftState>): void {
  const next: BaiduOpenapiDraftState = {
    appKey: patch.appKey !== undefined ? String(patch.appKey) : baiduOpenapiDraftStore.appKey,
    secretKey: patch.secretKey !== undefined ? String(patch.secretKey) : baiduOpenapiDraftStore.secretKey,
    authCode: patch.authCode !== undefined ? String(patch.authCode) : baiduOpenapiDraftStore.authCode,
  };
  if (
    next.appKey === baiduOpenapiDraftStore.appKey &&
    next.secretKey === baiduOpenapiDraftStore.secretKey &&
    next.authCode === baiduOpenapiDraftStore.authCode
  ) {
    return;
  }
  baiduOpenapiDraftStore = next;
  for (const listener of Array.from(baiduOpenapiDraftListeners)) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

const SETTINGS_ROUTE = "/deckystore/classic/settings";
const FAQ_ROUTE = "/deckystore/classic/faq";
const LOGIN_ROUTE = "/deckystore/classic/login";
const LIBRARY_ROUTE = "/deckystore/classic/library";
const LIBRARY_ROUTE_FULL = `${LIBRARY_ROUTE}?mode=full`;
const LIBRARY_ROUTE_SEARCH = `${LIBRARY_ROUTE}?mode=search`;
const SHOWCASE_ROUTE = "/deckystore/classic/showcase";
const GAMEPAD_BUTTON_X = Number((GamepadButton as unknown as Record<string, number>)["X"] ?? -1);
const HOME_PREVIEW_PANEL_SECTION_SELECTOR = quickAccessControlsClasses?.PanelSection
  ? `.freedeck-home-root .freedeck-home-preview-inner > .${quickAccessControlsClasses.PanelSection}`
  : `.freedeck-home-root .freedeck-home-preview-inner > div:first-child`;
const HOME_PREVIEW_PANEL_SECTION_ROW_SELECTOR = quickAccessControlsClasses?.PanelSectionRow
  ? `${HOME_PREVIEW_PANEL_SECTION_SELECTOR} .${quickAccessControlsClasses.PanelSectionRow}`
  : `${HOME_PREVIEW_PANEL_SECTION_SELECTOR} > div`;
const HOME_PREVIEW_FILL_ROW_CLASSNAME = quickAccessControlsClasses?.PanelSectionRow
  ? `${quickAccessControlsClasses.PanelSectionRow} freedeck-home-preview-fill-row`
  : "freedeck-home-preview-fill-row";
const BAIDU_OPENAPI_DEFAULT_APP_KEY = "hq9yQ9w9kR4YHj1kyYafLygVocobh7Sf";
const ABOUT_PLAYABILITY_QR = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKQAAACkCAYAAAAZtYVBAAAJ0UlEQVR4AeyY0W4bSwxDc+7//3NvggLNinFHVjWzHu+ySALTkigNxQeh//3yPyuwkQL/ffifFdhIARtyo2V4lI8PG9Iu2EoBG3KrdXgYG9Ie2EqBfQ25lUwe5iwFbMizlHafpxSwIZ+SyUlnKWBDnqW0+zylgA35lExOOksBG/Ispd3nKQVsyKdkCkkGCxWwIReKa+q6AjZkXTNXLFTAhlworqnrCrQNCXzAeb/1J/YqIL5N2aAWh5gPPazzKIYeP9TqtX8Vtw1Zbeh8KzBSwIYcqfNusQvMa0NeYIlXesJ0Q/769etj5m9VbKjdPBDztZ++Bcb5Wq9Y+bK45iuG2jxa38U6fxdPN2R3INffWwEb8t773+71NuR2K7n3QMsNCfHGgTGurgMiX3YTKb/maxwiv8YzrPwQ+TSufBDzIeKsXvkUQ+SDMdb6J/HTacsN+fQkTrQCnwrYkJ8i+GcfBWzIfXbhST4VuJwhId5An28MP3pzQS0/kH0C5fv8KvxA5F+dH5q/IbicId9wBx75oIANeRDDH1+vwOmGfP2TPcHOClzekBBvuOoyYFwPMQ4RV2/GbL6ML6vfPX55Q+6+AM8XFbAhox5GL1bAhnzxAtw+KrDckHrzZDiOV0cZP8Qbr9oh49e48kPsn+XPrlc+7Z9hrZ+Nlxty9sDr+My8gwI25A5b8Ax/FLAh/0jhDzsoMN2QEG8k6OGuSBD76400m1/5YNwf5sa1v2KI/aCHlb+LpxuyO5Dr762ADXnv/W/3ehtyu5X8HOhO37QNqTfZanz2cvQ91f5aD/FmUz6oxZVf+TS+Gmv/Km4bstrQ+VZgpIANOVLHsdMVsCFPl9wNRwq0DQm1mwdiPtSwPkZvIo0rhthP6yHGtV5xtz7jy+IwnhdiHHpY55mN24acPZD53kmB+bPakPM1NWNDARuyIZ5L5yvQNqTeUNmImq9Y67M4jG+ijA9iveZnGMb1MI5n/BqHuXyZvqv7K3/bkEpobAU6CtiQHfVcO10BG3K6pCbsKDDLkJ0ZhrUw92bSZtkNBbE/RKx8ipVfseZD5Nf8DCufYq2HcT+tX423N+RqAcy/lwI25F77uP00NuTtLbCXANMNCfEmyZ4LMV9vHMUwztd+Wb3mK9Z6jWcY4rwQsdZn/SDWQ8RVPs2HGh+M85U/w9MNmTV03AqMFLi+IUevd2w7BWzI7VZy74HahoR4Q2Q3kMqd5UPk13rFygexXuPVes1XrPyKNV8xxHk1XuXTesUZXxZXvi5uG7I7gOutwFEBG/Kohj+/XAEb8uUr8ABHBU43JIxvJIjx7IaBmA8RZ/VHMR59zuqzOPx1ng+t/cKPZjh+B2M+iHGI+Mj1zGeI9RDxMxyVnNMNWRnOufdTwIa83863frENufV67jdc25Bfd8/xVyU8xh591nzFML5ZlFPrFcOYD8bxKp/mK4ZaP62vYhj3Uz0Va78srvkZbhsya+C4FagoYENW1LpL7gvfaUO+UHy3/qlA25Awvkl+tozfQKzXmyTDke3jx//taVwxjPtDjGu9zjc7DrG/9oMY1/5VDJEPItb+Vf4sv23IrIHjVqCigA1ZUcu5yxWwIZdL7AYVBaYbEuLNocNAjOtNAjEOESufYhjna7+sPsvP6jWeYe2nGOL7NK78WRxqfMoPsV7jVZwYskrnfCvQU8CG7Onn6skK2JCTBTVdT4HphsxuFo3D+AbR/Oy5mg+RHyLW/C5/xgexv/aDcVzzFWt/GPNV8yHyab3OU8XTDVkdwPlW4KiADXlUw59frsDbGvLlynmAJQq0DZndEBBvjuorYFwPMQ4Raz+dF8b5Wg8xX/mq+RD5tF5x1k/zMwyx/2z+rL/G24ZUQmMr0FHAhuyo59rpCtiQ0yU1YUeB5Yas3iSarxjizdN5/Fet8iv+yun8zuaD+H6IWGet9oe5fDpPhpcbMhvgenG/qKOADdlRz7XTFbAhp0tqwo4Cyw0J8SaBiPXGgRiHiDW/+niIfFDD1f4w5q/yVfOr+mi+9oP4Hs3v4uWG7A7o+nspYEPea9/bv9aG3H5F8wZ8B6a2IWF8U+gNUhVF62HcL+NXvixf4xD7Q8Sar/0UQ6zXuPJBzK/GNT/rl+XDeB6tz3DbkFkDx61ARQEbsqKWc5crYEMul9gNKgosNySMbwyoxbObJ4urON18rYf4Hhhjrdf5INZrvIsh8lfnyfKr8y03ZHUg599Rge8325DfWvjTBgrYkBsswSN8K/ByQ2Y3iMYh3jzfT/n9Ccbx31nffyHmaz/F35W/P8G4/nfW3/9CrIeIs/7KPDsf4jzabzZ+uSFnP8h8762ADfne+7vc9Dbk5Vb63g9absjspoFwo/xQE2Jc+RQrgcYh8mk+xDhErPkZv8azes2H2F/jygcxHyKu5mf9lK+LlxuyO6Dr76WADXmvfW//Whty+xXda8C2Ias3huZXsa4HajeS1mt/jWcYxv279dX5ND/DOp/mQ3yfxrW+i9uG7A7geitwVMCGPKox+uzYKQrYkKfI7CbPKtA2JMQbA9ZifVh202RxiPMqv2Ko5Wt9No/mQ+wHEWu+Yqjla71imMun/G1DKqGxFegoYEN21HPtdAVsyOmSmrCjwHRD6o3UxdnjYHzTQIxn82T9qvUQ+0PE1X4P8odf6bzD5M8g1OaDWv5ni+HPdEMOuzloBRIFbMhEIIfPVcCGPFdvd0sUWG5IiDcGjHEybxrWm0lxRqD5imE8v+YrzvpDjV/5YFwPMa71iqvza30VLzdkdSDn31sBG/Le+1/7+n9gtyH/QTSXrFPgcoaEeCNBxColxDiMsdZnNxZEPs1XnPHDmC+rz/ppPdT6aX0VX86QVQGcv5cCNuRe+7j9NDbk7S2wlwCXM6TeSIph7k0EkU/Xq/01DrE+y9d6xVoPkR8i1nzFyq+4mq/1ik8ypLY1tgKPFbAhH+vib1+kgA35IuHd9rECyw2pN0aGH4/592+VD+KNpJWar3HFWX4Wh9o8EPMh4mo/zVcMkR8iVj1W4+WGXP0A819LARvyWvt8+9fc3pBvv8GLPWC6ISHeINDDmd4Q+as3Eozrq/2hx6fzV/tn9TCeT+sVQ6zP5qvGpxuyOoDzrcBRARvyqIY/v1wBG/LlK/AARwXahtQbYzU+Dv/1Wft9fXf81XiGj7WPPmf1Gn/EUfku48vi2quaP7te+RS3DamExrMUuCePDXnPvW/7ahty29XcczAb8p573/bVNuS2q7nnYDbkPfe+7attyG1Xs+9gKyezIVeqa+6yAjZkWTIXrFTAhlyprrnLCtiQZclcsFIBG3KluuYuK2BDliVzwUoFeoZcOZm5b6mADXnLte/76P8BAAD//4ecePEAAAAGSURBVAMA35bTmosE6mUAAAAASUVORK5CYII=";
const ABOUT_SUPPORT_IMAGE = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgMDA4MDhAQEBAQEBMSExQUFBMTExMUFBQVFRUZGRkVFRUUFBUVGBgZGRscGxoaGRocHB4eHiQkIiIqKiszMz7/xACpAAEAAgMBAQEAAAAAAAAAAAAABQMGBwQIAQIBAQADAQEBAAAAAAAAAAAAAAACAwEEBQYQAAEDAgMEBQgHBgUDBQEBAAEAAgMEERIFIVExMhOBQQaxItEVNVShYRRxk7LScyMW05GUUkJ0ckQzQ8FiU4OSwqLhNIKj8BEBAAIBAQYEBQQDAQEAAAAAAAECEQNBUTEhkRIEYRPRwaEFgVKxQhRxkoIi8fD/wAARCAFAAUADASIAAhEAAxEA/9oADAMBAAIRAxEAPwDUNPTy1crYYWl737mj9u86AAbyv3U0k9HMYJmYJBbS4Oh3EEaEFKSpmo52TQG0jL20uDcWII6wQv3W1s1fMZ53BzyANBYADcANiDk5T9ntHlX3lP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUogu5T9ntHlTlP2e0eVUog7aaknrJhBCzHIb6XAsBvJJ0AC/FRTy0kroZmFj2b2n9u8aEEbirqKtmoJhPA4NeARqLgg7wRsX4q6masnfNObyPtfSwFhYADqACDni4x09yqV0XGOnuVKAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiArpeM9HcqVdLxno7kHyLjHT3KpXRcY6e5UoCIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICul4z0dypV0vGejuQIuMdPcqVdFxjp7lSgIiICIiAiIgIiIC2f2C9MO/ppfrRrWC2f2C9MO/ppfrRoPTCIiAsYzduah9HLl7muEcw+IgdhAlidYE4nbizU6a69drLiz6qqmvoaClk5EtfK9hntcxRxsxvLAdMZGjVh0rn5PHJX0WYV9Sylqm09ZBWuc9sl3tY4xF7W2cC4EFtwUG1q6kir6WamlF2TMcw+640I94Oo94WL9lnVjKA0lZG9stFK6nD3NIEsbOB7CeIYTa42LJhJVfF4OUz4bk4udj8fNxcHLtw4dcV1wVsraKoiq5qmZkJDacQNZiY6WV/hecLS4Hq2WQR+V0cOW1+YRCqY99XJ8Y2n3Pia7wudxEkF2l7DcFF08MsXaysfy38uegjdjwnBiY9rbYt17DdvUlmDMvos0oswqJJI5pR8FGAPw3mQ3GPS4sb2N7arIn1EjaqOAU8jmPjc8zi3LYWkWY7W93dSCgZlTnMDl4Lue2ATkYfDgLsPFtv1bFAVeZVPn6gy+BzRGYZZ6oYQSWWLWC+9viHVtUXQ/idrc0dv5VHTx/LFhcp2igo5syrswjMxmbakk5jS1jOVYnl4mgkHQk3I00Qc3aaSuNJFS0LZRNWTMh50Yd+Aw6vkLm8Ogtf5rJ5JG0NI57y+RsEJc48T3CNup97jb9qroMwpszh59M/mR43MxWIuWGxtcC42HcV+oK2GokqY2Y8VM4MkxMc0XLcXhJFnC3WEGO9nJ8xrIJayuOBtTJjp4MIBhh3NubAku36/PrWZrTUBfnEUNfW5jmFMK2odDRwUbnMZEA5zW8zC12Jxwkuc6wWZZBV1UnxtFVyCaWhmEXPtYyxuaHMc4bsdtHIMzREQeXu3HpuT7mHuK1ytjduPTcn3MPcVrlAREQEREBERAREQFdLxno7lSrpeM9HcgRcY6e5Uq2LjHT3KpAREQEREBERAREQFs/sF6Yd/TS/WjWsFs/sF6Yd/TS/WjQemFBZtl8mZU3KiqpqOQOa9ksRIIc29g4AjEza24U4d2xYbTOzXK6erkzCQZiyKzofh4rVDxriDoxhZppaxOl9UEDnT4i7LsvrJqiKs/DfTZmyICL4oeHCQD/P/MzdYjVdzslzOufF50rYp4IHCQU9PFyhO9mrea5ztwOuEaEqay3PcszkAQStMjTcwyjBMxw/4O6xtbce9c8dNV5TNX1bqqorKV7XTNpcHMmZJe5bCb6tto1mnVsQd2T5xFm8UjmxywSwyGKaGUWfG8dR6jca6LupzWy0z/iBDBOTIGGMmRjRc8t5xWubWJCt54EBmazC5zGyYHDC8YgLYxvBG4/KyxSpzetiBcyOFw94fp87OvY7Ru2FB8rJaOTLJTWubmUmWFsk/LHLPxEIxXs0gN36i9rXXBWZpLJmPZ2WCWRlPWiYujvYPDomluMbiW36DuVD+0kcUL3vZTRB/wDmNcOIka3APjuOvW4UWO1T5sBgio38vg8Drs0t4RiBbpposy3DKYM7gbLnkz6dkYy9zWvlZbmThjHGzjYagizQT1rhz3OHy5NTfDMeyozURxQRnjaJgMRNtjTa/vBUP+YKwh4+Fo7SavHLdZ/9wxeLpX09o63wE01IcHB4H+HS3h8WmmmizMNxLKZaKoosqZlmUzQsqY4424nOAcxjnfiT4dTcm5BtvOmqyT4mGi+EpqifFLMOUwuBvM9jLuPhFgTvN7Bahd2mqI6nnCjo+fIzA6TC/GY2m9icW6621BV86gjrHxEu5PN5bBjdfDctjG8k7htWsYqMkzPL3ytyquhhppXueIJ4TJyHPN3clwI8JOoa7QKTyekGWSy0hbUzySD4qeukaBHNK92EtBB0cANGbg1S1O+qqJYqnFy6WSmafhpIsM7ZXG+J7r6Wb4SzavuZZpT5VTOqJ8ZaHBgEbS9znu3NAHWffYLWOmjpBRsewSzS45XyXmfjcC83wtOlmD+UdSkFhlSc2zOKjkoJW5fHIMc/PivUtGhDQw3YL64rkH3rM0Hl7tx6bk+5h7itcrY3bj03J9xD3Fa5QEREBERAREQEREBXS8Z6O5Uq6XjPR3IEXGOnuVKui4x09ypQEREBERAREQEREBbP7BemHf00v1o1rBbP7BemHf00v1o0G9s2ra2hZG+loHV4LiJGskaxzG20IBBxXOxdrK+J1RHTObIyd8HPwFhs1twCC8eDEDpa6vbWU76mSlbIDNGxsj49btY7cb2tr80qK2lpMPxFRDBjvh5sjGYrb7YiL2QY/mXZ/K83c4yxhlQ2x50LhHOw9RJbv92MFUZVQ5zl9QYp62OuosBwOlaRVNdpYEi4cN9y4k/JTtKMvdPPPTOgfLMGc58b2vc8MFm4sLjuGixSqyvP4Z5ZqHNmva97ninq4g5jbm+Br2gkNG4WAQSNTNlrZMxqGf8A2YIooqlwElw0+NjdbMO+/h12rHTWQPhfKx7XhjS4gHWwF929d8zs1qMpzBmZU1PC8MAa6B+Jso/mda5LbWG83OxaRdDKMRjxNbfDfeNQoylDGauofWzGSQ7zcAbgD1ALtgqvhLEC4/iHUu7zUxzcRfhJDRG0keN2uJospmPKKfl4XsOMaucL238PvNvaqZ1a1dUaNp5siy3DWQNmLna3FtOo22L5vmmiBd4MJFxfS2vVt71flcEcNKOViwOc5zQ4WIF7bui6P+IljlDRyngkMcfYRbrVvxc88UI6B8cr5XvabgNZcW0vf2nRbvy+upoIcupXvtLUQ/hNwuOLltu7xAYRYbSF5xe6WXDFUubCGayYiOYN9jfccTtfddbza7NaXLcuiyump6n8EB000ga2PQWOEEF2IX4T0KyYxMx3RbHLMcJ6ozs5Y282dVMHxMEsJfJHzGOZjjdhkbiFrsd1EdRWOUsOU9mqYxGoZC0uMjnVEwL3vNruOIi50HCFI0sVZJQGPMJIxO9r2yPpi5gaHXAwOdqHNHXtWO0nZDJITzDCat//AFKiQzXPvGjD/wCKxFM5dn+XZtNLDRymYxNxOIjeGWvbRzmgFStPLUyS1DZafksY8CF/Ma/nMw3L8I1ZY6WKrE1DRxzBr6eFlOAZWswNEQtcY2t4bjUXGqj6LP8AK8xn+Hpapk0uEuwtD+EbzctDevag0F249NyfcQ9xWuVsbtx6bk+4h7itcoCIiAiIgIiICIiArpeM9HcqVdLxno7kCLjHT3KlXRcY6e5UoCIiAiIgIiICIiAtn9gvTDv6aX60a1gtn9gvTDv6aX60aD0thbcusLnQm2ttl1FV2V0OZBoq6aKfBfDjFy2++x3i9hdQmZ9nIM1qOdNV17BhDeVFPgi068OE6nrWUU0DKWGOFhcWxsaxpe4udZotq46k+9BDUORZXlkrp6WlZA8sLC4Ofw3BI8TiBuH7FgObflesqX1MubvilIAJpqo28IsLNa14HQtmV+Y0WXRh9ZPHAx1wMZ4toDdS7TqAK4YMpyjltlgoaIte0PY4QReIOFwQS3rQYTlvwLsuzJuXZhV5jbBiE7nvwe5mJjOIXva+5UxwRwmzTcFrTYtsR7iFMOqMygyvMJqiipqDAAYWRODza9iZMHh2Wtb5LBWZvFIHOJuQAC5x8TvmNw9wHUue9prbfGHTSnfXHKJzx8sIbPZ6eINDXtZKDfCOsHfe247CoWkzGWWVjcTWxtN9Trp1E+VY/Uxw1WYWZcMkubA3INjexN9Fa7KXU5df8ZwbdjRp18TvlsG9TnTi8ZxxZGpNJxxiG0anPKGNrA1wL72eyMYgPfiuGg3+a4vPVLga52IOJtgAxHf7tNVqUtkiviY5t9oIVUc7o33BIIOisivbGOf3VWt3TnENxZbkcWbxVk1a90LnvJiAsDZgNjrpb3daybMIctpaHKqetzWsocEBaz4dz2CYNwgl4Yx400tfatXUmdVJIbIHPZp+Iwajqs+1hbbdbvqJsxNDQyUVBS5hGYryxyvaH7hblknBrrfenPJOMOR0XZztH8NT/GuqnwR4WNE8jZHtAF3PHhLnaXJtdZhl8GW5XSCKlfFHTte4X52JuMnxAvc4+K+8X0URRzUUEdLUz5azLqiol+HawQNdIHuJABfEzRrgL3NhbepKpynKpoBRzQQCJ0hlbFfl3k1u9uEtdi1N7bVqCSZT0bzM9kcDzUAc4hrHc0NFhzN+IAaaq6Gkpqb/ACYIYur8ONjPqgLFqLsplGX1TKqmhkjjuW/jSluoI1a5xvoVkrqTFVsqebOMETo+UH/AILsRBxuZbV43A33IPN3bj03J9zD3Fa5Wxu3HpuT7iHuK1ygIiICIiAiIgIiICul4z0dypV0vGejuQIuMdPcqVdFxjp7lSgIiICIiAiIgIiIC2f2C9MO/ppfrRrWC2f2C9MO/ppfrRoPRE5qxNTiFsLoi53xBeXB7W4fDywNCcW+/Uo45dPPFJHU1kzr1POjdDaBzI2uBbCS2+JotZxOrlkBNhdYdS5jWZzBV/D08+XFtm09RUxg4zc3dyTY6W6yRqgyWoo6arwfEQRTcs4mcxjX4TtGIGyop6n4oVDI45oDDI6EGWPC0loFnxi/jj10Ol7KRYHBrQ44nAC5ta56zbqvsWKMzduaTV1DQmWOSnY5pqzEHQRzXw4BiIxObvtaxsUERLl09BlWYOra6avfM0F5cMLGWNrRMB8IN9bHq3LUZjpqeLHHTNkLnWbjJIAAvd1zZeg8wpZqjLJafSaV0IaTpGJHi1zsbiI6FpR3ZzOH+E09h1NE0WnQX+1MNyw50jjMySQtNsRNg1rQAx1gN2mq645nPlkcbWdbCdo6/apmo7K5y6NwZS3cR/1Yh1j/AJqp3ZnPeqixeBrbGaHTCdLnHqQOtW1mIVzzYbm85wxx9RJdb5aLEb6rZlV2Qz+dzSKPcLf50P8AvIuD8k9oPU//AO0H6iy85lteUMXppS1wGIhpIvYkftsvTsGVVVXleVvo6+ahkggbhwgPheCB/mRkjFa2lz0LS0PYrPr+Kla0fewnuevSdDST02VQ0oeGTR04jD7B4ZIGWDrbnWPV1qCSx9a+mfP8TFy6aCFshqy4FrzrjHLbd7cNr9d1xZhk+WdoIoZJ2c0BuKGVjnscGvAN2kEb9DqCv3ljq5lMY82dSmYOc0PjcMMsdhZ7mkAAnW4At7lJCjp3VTawXMgh5IIe7By8WK2AHBe/Xa6jmN8GEC/Kayky+OlyyufC+N+ISVIFQXNN/wAMkjRtyLWGgFlIZT52Ecjcz+FLw60b6fFZ7bb3B2432fsSWtqaJtVNVQ44WSMEApWvlmcx1gS9m0OPVpZZCtHl7tx6bk+5h7itcrY3bj03J9xD3Fa5ViAiIgIiICIiAiIgK6XjPR3KlXS8Z6O5Ai4x09ypV0XGOnuVKAiIgIiICIiAiIgLY/YmeGnzZz5pY4m/DyDFI9rG3xM0u4gXWuEQe0PO2XevUf7xF9pPO2XevUf7xF9peLrBLBB7R865d69R/vEX2k865d69R/vEX2l4usEsEHtHzrl3r1H+8RfaXzzrlp/xtH9PF9peL7BLBB7PGaZa0WFbRgDcBPF9pcMFRk1NLUSxVdI19S8PlPxLDicG4QbGQgabLLx9YJYIPYM9Rk1RNTzyVdI6Smc50R+JYMJe3CdBIAbjbddxzTLXAg1tGQd4M8NvrLxhYJYIPaHnXLfXaP6eL7S++dcu9eo/3iL7S8XWCWCD2j51y716j/eIvtJ51y716j/eIvtLxdYJYIPaPnXLvXqP94i+0nnXLvXqP94i+0vF1glgg2B2zmiqM4e+KRkrOTEMTHB7bgG4u0kLAERAREQEREBERAREQFdLxno7lSrpeM9HcgRcY6e5Uq6LjHT3KlAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAV0vGejuVKul4z0dyBFxjp7lSrouMdPcqUBERAREQF0RQSzkiNpda1938zg0DXrLiAAuddlPVz0pcYZDGXYb2trgcHN3g7nAFBZDRVFQZOWwO5ZAecbA0E3A8TnAG9jaxUvFkdVJGHkxsu57NZIyAQzE27g+3jPh92/cuzLnAQudI65qai5s0OI5cUpu8BkmEPkcAPBewcQNFMh8IswSRGaaOOWlDmkRsmaJPxMfKiBaWu8BLT4x4rAIMCZSSP57btD4W4jGSLuAPiwEXacG867tQumqy6akaxzyw3Ia8NexxikJdaN4a4nFZuLdbqXbBFG746nj5UrWtaY5nNaHYudEzEH7w0gnoN1mtXLaOSRs3KbLOTDMyaIg2ZLYnBGxwY4tw+MuN+vRBrs5dUmeeCJhmMDy1xbu0JF9SN9l2HJK8Qsk5LyXPc3BYXAaGkOvitY3t0L9Vs7PO1Q+pYalgne1zS5zTgDreEtIN2jh6lkGCnHhlo4PgIi6ds7ZJ/xBIAAIyZdZX4Q0s/kINxogxGPLal1THTPjfG95YOHFha51sZw30XRTZRWVLiBE9oAk8ThbVjS7DYkHxWsPmrMlw+cITzjTjnR2a0PcZLyC0fhsLbS42UzE+OMfEtNIQ50sQlq/i3TG4LXNkMV4r4DoBubbrQYbPTzUzgyVhjcRextu26ErspsvnqmF7DC1jQS50k0bMIbvcWk47C+/Cu7OooIKp0UDYGtYXC0XOuNd0nN/m/t0Urk+IQTlzqBjPhptZGMfNxNuZGta6Qs9xGulkGP+bZXMa6N8chdHJIGtJxObHI5jsFx4yMOOw1w9Si443yvayNpe5xs1rRcknqAWwuc00kM7vhTDC+ojDhSxtdK7wujbCxzdMRccR3AAk6qFyyZ7Q5rHUMUkj3MIlZNzZA/Tlt5TThZfTC0tJOhuEEZVZc+nj5jZI52tOCYx68mT+B20dQePCSCAuGCndPzSCGiKN0jib9VgG6fzPcQ1vvKzYB1IZuXJlERZ+FI9jKpzRi0wOu18ZBsRZwIK5KCcMNY4HLmNDg9gdZrTMLiN0fMOPlx6yWsdbCyCDOWTsuXYQBC6W+/hjbJgI3h2F43hczKOU1BgfaNzQXSE6iNrW4nF1r7hvG++m9bHhdGzmvnABfTMLJDJN48FKzHI5rHDwtuG42jFcnYsco3cqtqxM2jiYWYpGTSY2y7nNbHK9xJEjrPcdfCgg6bLZalr3Y4WYY3SWfLE13hto5rnhzL7XCyqgy+aoqBTsMRebaiWItsSNzg7C4i+rWklZ/SiukYHHHKXc4ukZGA17TG9zbEsIkjLg3AbtN9C0hY210vnCOSpa+lkbE3ALww4i1uElz5GiMY/Fc4TvtZBxHJqgY3cynEbcRErpmYXNa4NLhgL7aubcHdiCi6mkkpZGxuLHlzGvHLOMFrhcdV9Rru3LP5TyzTziPL2HkyCOEVkbaYMfI4EujNuYHa4sLg0n5WWKZlI6GsMjebBUb5MMwe1pc0EcmRlnYS07juGl0EaaOQUzJ7O8Ur48GB1xha12L5HFZcYjeXBga7E4gBtjck6AAbzdZXU19bDRUbTVVAkk50xPNfi5bi1sd9b2OFzh87q0yPlq8kdI9z3FkBLnEucb1T95Ou5BHuySrbPSwuY8fEcsYixwaxzxiLCessbq7pUdLl9VC9rXwyMD34I3SNMYeb6ausBt36LJmTQUtLM5ksszH1bY5vw+U8MfHKHCNxe/Ujr02bioqa0FEOXKJQ2vcWSW0cGwts7C4e/UHrQRFRST0haJmYC4OI1aeFxYeEnc4EWXEr5JpJiC9xdYEC/vJcf2kkk7ySqEBERAREQFdLxno7lSrpeM9HcgRcY6e5Uq6LjHT3KlAREQEREBERBK09fJTCINazDHIZSDf8QluDxkG9g0kNta1yug5lgjDKeEU5aWlrxLLI5mF+OzMbiGXdq6w1UEiCXp8xlp55ZmNjHOuHtAwtwlwcWtscTASP5SDbcV0uzMSholp2SeMPf43sDsDXNja0N0jYwO0a3esfRBLisjdPPPNTRzvlcXgOc8RsLiSfC0guGwFyv871LvDIIZIeqndG0QN/sY3DgP8AyaQ7aVAogmY6yCGqZUR0jW4LObGZZC0SNNw+/Fb/AIEn5rlp6nlF4kZzon6vixuY1zhwuJbrdtzZcCIOqpndVTyzOABkcXEDcL9QvquqmrBTRyNbDG58gLDI4uNmEtJZgvgN7byL2Ki0QZDHnE4cTMxlQ27HMjd4WRPjvgMbWWDQLkFoFnDeuakzB1JLJLyo5pJAfHJjxNLr4nMLHNIc6+/eOpQ6IMhhzRsGIMoqQNkaWSN/GONh3gl0rvmDa4OoUbBVupwQyOAkm4dJEyRzfcC8EW6FwIgyTztiOJ9JA95iETn4p24mYQ2xDZQ0XA1wgKOFZy3ufFT00eICzTHzg23W3nF9r9ajEQT5zWRhLoI44HvA5slg98m1pu0MbGetjWAHruuT4mB03NfSRkYf8pr3sjL/AOOwNw09bGkDZZRaIJU1olldJUQMnu0NazE+JkbW7gwRkWaBpbp3o6sEtW6pmhZLiN+US4R3As0GxuWtsNL6galRSIJP4zm1Dp6mMVJdva5zox7rcu1g0aBo0sv3JXufUwTtjjj5HLEUYxFjREbgEuJcbnUkm5uolEEtPXc2IxNp4YWmUSuwc0lzgHDXHI/SzjusvxU1YnjjiZDHBGxznhrC913vABcXPc47mgAblGIgIiICIiAiIgK6XjPR3KlXS8Z6O5B8i4x09yqV0XGOnuVKAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiArpeM9HcqVdLxno7kGR+YczicCacuGurHMd1e511CSUVXFx087fnG/yL0gvq+Yr9T1I40pPWPd6U+HrsmXmA6b9Pmi9Mvijk42Md/c1p7wox+VZfJxUkB+TA36tl0R9Trt05+0+8Qrnw07LfJ55Rb0f2cyt/+gWf2yPHeSo5/ZShdwyVDP8A9Nd3tXRH1LQnjF4+2f0lCfD38pacRbTf2QZ/JVuH90YPc4Lgf2RqBwVMLvm17ftK6PHeHn9+P7ifZD0dTd84a7RZs7stmLdxgf8AJ5He0Lid2dzRv+gHf2yMP/qV0eJ0J4atOuP1Q9O/4yxZFOuybMm76SboAPcSuN1BWM4qaoH/AGn+RXRq6c8L0n/aG9tt09EGiylvZ3NHf6Ab/AHSMH/qXa3stmJ3mBnzkJ7mlUz4rQjjq065/RP07/jLCUWxGdkag8VTC35Ne77K72dkGfz1bj/bGB3uKpnx3h4/fn+on2T9HU3fNqxFuNnZShbxSVD//ANNb3NUizs5lbP8AQL/7pHnuIVE/UtCOEXn7RH6yn/Hv5NFr6Nd2vyXoWPKsvj4aSDpYHfWupNkUcfAxjP7WtHcFRP1OuzTn729oTjw07bfJ50joquXgp53fKN/kU35hzOZ5Ipy0aavcxvV7zf2Ley+Lnt9T1Z4UpHWfZZHh675ERF4jsEREBERAREQEREBfV8RAX4LWne1p+YBX7RBzGngdvhiPzjZ5FQaCjdvpqc/9pnkUgil3TvnqzEbkScroD/hKf6NvkVZyjLj/AISD/wAVNIpd9/yt1lmI3R0QXmXLfVIf2Hyr8+ZMs9Ui/wDd9pT6LfV1Pzv/AJT7nbXdHRAeZMs9Ui/932l98y5Z6pD+w+VTyJ6up+d/8p9ztrujpCFGUZcP8JB/4qwZXQD/AAlP9G3yKWRZ33/K3WTtjdHRHigo27qanH/aZ5FeKeBu6GIfKNnkXSij3Tvnq3Ebn4DWjc1o+QCsXxFFr6viIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgmI4o3akR2018eE6dXfbq1XLLCcYDAD4b6CwPvF9/7SuiOoY3S5AB04twbbqI1J11XFO8SFtiTZoGt9/SSV6OpbT9OMYmc7OUuesW7tp8PL/D7R5VfBGCSHMBIuDxnf/aCNFHq6OQsI4bX62tPeFzUtStonE+ecT8IWWiZjj8HbPGyNujALXF/xNdfeLe1c8LWkOc5rnWsLD/lfXcdy/csrXh+lyXaHC0WF9o11G1VxPDWuBc5ty03aL7r6bxtVs2pOpE8sY8v/ABDE9u3LpfFGLM8VwJDi0sS2+h0vpaysjjiMbfDd3hdsJFz7+vq2gLl5rbyOxO1L8LbfxAi5N9N6/ccwja3xONrnC3S97DVx2e66srfT7szFcY8uGYx/9xZMWxtfqaOIYCNG3AcW394Nr/JdAiiNvCNcJ4tN23DuN9VwSPbJg8R00OIa77303roNQ251k1N7g2t/xDdnSFsX0+60z2c8Y4bmTFsRx2vxHGx75LNxtAuLnDqdAL6DiP7Av3yrsP4X+niuMe/Fa28g6KoSta9+ri1xDtNNcQduP7F+mzMuXENbvtYOubg9eK3zUItp4xOP3Z4eflP25tmLeexHoiLgdAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiICIiAiIgIiIP//Z";

function buildLibraryRoute(mode: "full" | "search", forceRefresh = false): string {
  const params = new URLSearchParams();
  params.set("mode", mode === "search" ? "search" : "full");
  if (forceRefresh) params.set("_fd", String(Date.now()));
  return `${LIBRARY_ROUTE}?${params.toString()}`;
}

function getLibraryRouteSignalFromLocation(): { mode: LibraryRouteMode; requestKey: string } {
  const mode = parseLibraryRouteModeFromLocation();
  if (mode !== "search") {
    return { mode, requestKey: mode };
  }
  try {
    const params = new URLSearchParams(String(window.location?.search || ""));
    const token = String(params.get("_fd") || "").trim();
    return { mode, requestKey: token ? `${mode}:${token}` : mode };
  } catch {
    return { mode, requestKey: mode };
  }
}

function resolveSteamClientForKeyboard():
  | {
      Input?: {
        ShowVirtualKeyboard?: () => void;
        ShowKeyboard?: () => void;
        HideVirtualKeyboard?: () => void;
        HideKeyboard?: () => void;
      };
      System?: {
        ShowVirtualKeyboard?: () => void;
        ShowKeyboard?: () => void;
        HideVirtualKeyboard?: () => void;
        HideKeyboard?: () => void;
      };
    }
  | null {
  const resolveFromHost = (host: Window | null | undefined) => {
    if (!host) return null;
    try {
      return ((host as unknown as { SteamClient?: unknown }).SteamClient || null) as
        | {
            Input?: {
              ShowVirtualKeyboard?: () => void;
              ShowKeyboard?: () => void;
              HideVirtualKeyboard?: () => void;
              HideKeyboard?: () => void;
            };
            System?: {
              ShowVirtualKeyboard?: () => void;
              ShowKeyboard?: () => void;
              HideVirtualKeyboard?: () => void;
              HideKeyboard?: () => void;
            };
          }
        | null;
    } catch {
      return null;
    }
  };

  return (
    resolveFromHost(window) ||
    resolveFromHost(window.top || null) ||
    resolveFromHost((window as unknown as { parent?: Window }).parent || null)
  );
}

function showSteamDeckKeyboard(): void {
  const steamClient = resolveSteamClientForKeyboard();
  try {
    steamClient?.Input?.ShowVirtualKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.Input?.ShowKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.System?.ShowVirtualKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.System?.ShowKeyboard?.();
  } catch {
    // ignore
  }
  try {
    const manager = (window as unknown as { SteamUIStore?: any })?.SteamUIStore?.ActiveWindowInstance?.VirtualKeyboardManager;
    manager?.SetVirtualKeyboardVisible?.();
    manager?.SetVirtualKeyboardVisible_?.();
  } catch {
    // ignore
  }
}

function hideSteamDeckKeyboard(): void {
  const steamClient = resolveSteamClientForKeyboard();
  try {
    steamClient?.Input?.HideVirtualKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.Input?.HideKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.System?.HideVirtualKeyboard?.();
  } catch {
    // ignore
  }
  try {
    steamClient?.System?.HideKeyboard?.();
  } catch {
    // ignore
  }
  try {
    const manager = (window as unknown as { SteamUIStore?: any })?.SteamUIStore?.ActiveWindowInstance?.VirtualKeyboardManager;
    manager?.SetVirtualKeyboardHidden?.();
    manager?.SetVirtualKeyboardHidden_?.();
  } catch {
    // ignore
  }
}

const LIBRARY_GRID_COLUMNS = 5;
const LIBRARY_PRIORITY_COVER_COUNT = 18;
const LIBRARY_COVER_WARM_BATCH = 24;
const LIBRARY_COVER_WARM_BATCH_RESOURCE_POOL = 10;
const COLLECTION_VISIBLE_PRIORITY_COUNT = 4;
const COLLECTION_GRID_COLUMNS = 4;
const COLLECTION_FETCH_CONCURRENCY = 2;
const COLLECTION_OVERVIEW_REQUEST_PAGE_SIZE = 9;
const RESOURCE_POOL_REFRESH_POLL_DELAY_MS = 1400;
const RESOURCE_POOL_PHONE_FORM_URL = "https://docs.qq.com/smartsheet/DZU5OTWZLbERiaHpD";
const LIBRARY_COVER_RESOLVE_CONCURRENCY_PC = 6;
const LIBRARY_COVER_RESOLVE_CONCURRENCY_RESOURCE_POOL = 3;
const LIBRARY_COVER_RESOLVE_CONCURRENCY_EMULATOR = 3;
const LIBRARY_COVER_RESOLVE_DELAY_MS_EMULATOR = 180;
const LIBRARY_COVER_RESOLVE_DELAY_MS_RESOURCE_POOL = 80;
const LIBRARY_COVER_RESOLVE_CONCURRENCY_PS2 = 5;
const LIBRARY_COVER_RESOLVE_DELAY_MS_PS2 = 24;
const LIBRARY_COVER_RESOLVE_CONCURRENCY_PS1 = 6;
const LIBRARY_COVER_RESOLVE_DELAY_MS_PS1 = 18;
const LIBRARY_COVER_RESOLVE_CONCURRENCY_PSP = 6;
const LIBRARY_COVER_RESOLVE_DELAY_MS_PSP = 24;
const CATALOG_COVER_STATE_FLUSH_DELAY_MS = 16;
const SETTINGS_EMULATOR_COVER_QUEUE_DELAY_MS = 450;
const SETTINGS_EMULATOR_COVER_QUEUE_CONCURRENCY = 1;
const RESOURCE_POOL_SUBMIT_PLATFORM_OPTIONS = [
  { value: "oktlaF", label: "PC" },
  { value: "oGzRbj", label: "Switch" },
  { value: "oY9W3I", label: "PS1" },
  { value: "oWjWRm", label: "PS2" },
  { value: "oDDDWH", label: "PS3" },
  { value: "oBnQ0v", label: "PSP" },
  { value: "oAE77r", label: "3DS" },
  { value: "oq6swB", label: "NDS" },
  { value: "oIo7C2", label: "GBA" },
  { value: "oK7sYd", label: "MD" },
  { value: "oKmDEZ", label: "FC" },
] as const;
const EMPTY_RESOURCE_POOL_SUBMIT_FORM: ResourcePoolSubmitPayload = {
  name: "",
  english_name: "",
  access_code: "",
  share_user_version: "",
  platform: "oktlaF",
  share_url: "",
  executable_name: "",
};

function getResourcePoolPlatformLabel(value: string): string {
  const normalized = String(value || "").trim();
  return RESOURCE_POOL_SUBMIT_PLATFORM_OPTIONS.find((item) => item.value === normalized)?.label || "未选择";
}
const WARMED_LIBRARY_COVER_URLS = new Set<string>();
const LOCAL_API_BASE_FALLBACK = "http://127.0.0.1:20064";

function resolveLocalApiBaseUrl(proxyBaseUrl = ""): string {
  const normalizedBase = String(proxyBaseUrl || "").trim().replace(/\/+$/, "");
  return normalizedBase || LOCAL_API_BASE_FALLBACK;
}

function getLibraryPriorityCoverCount(mode: NativeLibraryKind): number {
  if (mode === "resource_pool") return LIBRARY_COVER_WARM_BATCH_RESOURCE_POOL;
  if (mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade") return 12;
  if (mode === "switch") return 15;
  return LIBRARY_PRIORITY_COVER_COUNT;
}

function getLibraryCoverWarmBatch(mode: NativeLibraryKind): number {
  if (mode === "resource_pool") return LIBRARY_COVER_WARM_BATCH_RESOURCE_POOL;
  if (mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade") return 12;
  if (mode === "switch") return 15;
  return LIBRARY_COVER_WARM_BATCH;
}

function getLibraryCoverResolveConcurrency(mode: NativeLibraryKind): number {
  if (mode === "ps2") return LIBRARY_COVER_RESOLVE_CONCURRENCY_PS2;
  if (mode === "ps1") return LIBRARY_COVER_RESOLVE_CONCURRENCY_PS1;
  if (mode === "psp") return LIBRARY_COVER_RESOLVE_CONCURRENCY_PSP;
  if (mode === "resource_pool") return LIBRARY_COVER_RESOLVE_CONCURRENCY_RESOURCE_POOL;
  if (mode === "library") return LIBRARY_COVER_RESOLVE_CONCURRENCY_PC;
  return LIBRARY_COVER_RESOLVE_CONCURRENCY_EMULATOR;
}

function getLibraryCoverResolveDelayMs(mode: NativeLibraryKind): number {
  if (mode === "ps2") return LIBRARY_COVER_RESOLVE_DELAY_MS_PS2;
  if (mode === "ps1") return LIBRARY_COVER_RESOLVE_DELAY_MS_PS1;
  if (mode === "psp") return LIBRARY_COVER_RESOLVE_DELAY_MS_PSP;
  if (mode === "resource_pool") return LIBRARY_COVER_RESOLVE_DELAY_MS_RESOURCE_POOL;
  if (mode === "library") return 0;
  return LIBRARY_COVER_RESOLVE_DELAY_MS_EMULATOR;
}

function shouldPrefetchCatalogPage(mode: NativeLibraryKind): boolean {
  return mode === "library" || mode === "resource_pool" || mode === "switch" || mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade";
}

interface ApiResponse<T> {
  status: ApiStatus;
  message?: string;
  data?: T;
  url?: string;
  reason?: string;
  diagnostics?: unknown;
}

interface StorageMount {
  path: string;
  label?: string;
  free_bytes?: number;
  total_bytes?: number;
}

interface LoginState {
  logged_in: boolean;
  user_account: string;
  message: string;
}

interface QqdocsLoginState extends LoginState {
  source?: string;
  reason?: string;
  diagnostics?: unknown;
}

interface BaiduOpenApiLoginState extends LoginState {
  configured: boolean;
  uid?: string;
  expires_at?: number;
  app_key?: string;
  app_key_hint?: string;
}

interface BaiduAlistAuthLoginState extends LoginState {
  configured: boolean;
  uid?: string;
  expires_at?: number;
  client_id?: string;
  client_id_hint?: string;
}

interface CtfileLoginState {
  configured: boolean;
  token_hint: string;
  message: string;
  updated_at?: number;
}

interface InstalledGameItem {
  game_id: string;
  title: string;
  install_path: string;
  size_text?: string;
  status?: string;
  platform?: string;
  categories?: string;
  steam_app_id?: number;
  square_cover_url?: string;
  cover_url?: string;
  proxy_cover_url?: string;
  proxy_square_cover_url?: string;
  remote_cover_url?: string;
  remote_square_cover_url?: string;
  display_cover_url?: string;
  preview_cover_url?: string;
  cover_candidates?: string[];
  playtime_seconds?: number;
  playtime_text?: string;
  playtime_sessions?: number;
  playtime_last_played_at?: number;
  cloud_save_last_uploaded_at?: number;
  playtime_active?: boolean;
  updated_at?: number;
}

interface MissingSteamImportItem {
  game_id: string;
  title: string;
  install_path: string;
  platform?: string;
  steam_app_id?: number;
  reason?: string;
  status?: string;
  message?: string;
  appid_unsigned?: number;
}

interface MissingSteamImportListData {
  total: number;
  items: MissingSteamImportItem[];
}

interface MissingSteamImportRunData {
  requested: number;
  imported: number;
  failed: number;
  skipped: number;
  needs_restart?: boolean;
  items: MissingSteamImportItem[];
  message?: string;
}

interface InstalledState {
  total: number;
  preview: InstalledGameItem[];
}

interface PlayHistoryShowcaseData {
  total: number;
  played_total: number;
  active_total: number;
  total_playtime_seconds: number;
  total_playtime_text?: string;
  generated_at?: number;
  items: InstalledGameItem[];
}

interface PlayHistoryShowcaseMediaData {
  game_id: string;
  title: string;
  categories?: string;
  app_id: number;
  cover_url: string;
  square_cover_url: string;
  hero_url: string;
  screenshots: string[];
  source?: string;
  matched_title?: string;
}

interface TaskItem {
  task_id: string;
  game_id: string;
  game_title?: string;
  game_name?: string;
  file_name: string;
  status: string;
  progress: number;
  speed: number;
  error_reason?: string;
  notice?: string;
  install_status?: string;
  install_progress?: number;
  install_message?: string;
  archive_state?: string;
  archive_error_code?: string;
  archive_entry_file?: string;
  archive_missing_parts?: string[];
  archive_stage_timestamps?: Record<string, number>;
  archive_last_failure_code?: string;
  archive_last_failure_message?: string;
  archive_last_failure_at?: number;
  installed_path?: string;
  updated_at?: number;
  steam_import_status?: string;
  steam_exe_candidates?: string[];
  steam_exe_selected?: string;
  steam_needs_restart?: boolean;
  resume_attempts?: number;
  last_resume_reason?: string;
  last_resume_at?: number;
  resume_from_bytes?: number;
  resume_capable?: boolean;
  resume_state?: string;
  resume_message?: string;
  display_progress?: number;
  bundle_collapsed?: boolean;
  bundle_member_count?: number;
  bundle_member_task_ids?: string[];
}

interface CancelTaskPayload {
  task_id: string;
  delete_files?: boolean;
}

interface FrontendDebugLogPayload {
  message: string;
  details?: unknown;
}

interface KeyboardBridgeRequest {
  request_id: string;
  title?: string;
  placeholder?: string;
  value?: string;
  password?: boolean;
  field?: string;
  source?: string;
}

interface SettingsState {
  download_dir: string;
  install_dir: string;
  emulator_dir: string;
  alist_base_url: string;
  alist_token: string;
  alist_remote_path: string;
  split_count: number;
  aria2_fast_mode: boolean;
  force_ipv4: boolean;
  auto_switch_line: boolean;
  page_size: number;
  auto_delete_package: boolean;
  auto_install: boolean;
  lsfg_enabled: boolean;
  emulator_crt_enabled: boolean;
  show_playtime_widget: boolean;
  show_freedeck_library_entry: boolean;
  cloud_save_auto_upload: boolean;
  cloud_save_prefer_baidu_openapi: boolean;
  screen_off_download_auto_suspend: boolean;
}

interface ScreenOffDownloadState {
  enabled: boolean;
  auto_suspend_after_complete: boolean;
  inhibit_active: boolean;
  active_tasks: number;
  current_task_id: string;
  current_title: string;
  current_stage_text: string;
  current_progress: number;
  current_speed: number;
  had_active_tasks: boolean;
  download_completed: boolean;
  message: string;
  last_error: string;
  updated_at: number;
}

interface PanelState {
  login: LoginState;
  quark_login: LoginState;
  baidu_login: LoginState;
  baidu_openapi_login: BaiduOpenApiLoginState;
  baidu_alist_auth_login: BaiduAlistAuthLoginState;
  ctfile_login: CtfileLoginState;
  installed: InstalledState;
  tasks: TaskItem[];
  settings: SettingsState;
  library_url: string;
  login_capture?: Record<string, unknown>;
  baidu_login_capture?: Record<string, unknown>;
  power_diagnostics?: Record<string, unknown>;
  screen_off_download?: ScreenOffDownloadState;
  store_health?: Record<string, unknown>;
  background_health?: Record<string, unknown>;
  subsystem_health?: Record<string, unknown>;
}

interface SettingsPayload extends Record<string, unknown> {
  download_dir?: string;
  install_dir?: string;
  emulator_dir?: string;
  alist_base_url?: string;
  alist_token?: string;
  alist_remote_path?: string;
  split_count: number;
  aria2_fast_mode: boolean;
  force_ipv4: boolean;
  auto_switch_line: boolean;
  page_size: number;
  auto_delete_package: boolean;
  auto_install: boolean;
  lsfg_enabled: boolean;
  emulator_crt_enabled: boolean;
  show_playtime_widget: boolean;
  show_freedeck_library_entry: boolean;
  cloud_save_auto_upload: boolean;
  cloud_save_prefer_baidu_openapi: boolean;
  screen_off_download_auto_suspend: boolean;
}

interface ScreenOffDownloadPayload {
  enabled?: boolean;
  auto_suspend_after_complete?: boolean;
}

interface UrlResponse {
  url: string;
}

interface ClearLoginResponse {
  logged_in: boolean;
  user_account: string;
  message: string;
}

interface SwitchEmulatorStatusData {
  installed: boolean;
  exe_path: string;
  message: string;
  diagnostics?: Record<string, unknown>;
}

interface InstalledEmulatorRepairCandidate {
  emulator_id: string;
  display_name: string;
  platform: string;
  source_name: string;
  exe_path: string;
  root_dir: string;
  message: string;
  diagnostics?: Record<string, unknown>;
}

interface InstalledEmulatorRepairCandidatesData {
  emulators: InstalledEmulatorRepairCandidate[];
  total_count: number;
}

interface InstalledEmulatorRepairResultData {
  ok: boolean;
  emulator_id: string;
  display_name: string;
  message: string;
  messages: string[];
  root_dir: string;
  exe_path: string;
  status_before?: SwitchEmulatorStatusData;
  status_after?: SwitchEmulatorStatusData;
  result?: Record<string, unknown>;
}

interface ManagedEmulatorCardConfig {
  packageGameId: string;
  title: string;
  installLabel: string;
  status: SwitchEmulatorStatusData & { loaded: boolean };
  downloading: boolean;
  onDownload: () => void;
  onRefreshStatus: () => Promise<void>;
}

interface RuntimeRepairCandidate {
  game_id: string;
  title: string;
  install_path: string;
  prefix_ready: boolean;
  prefix_message: string;
  steam_app_id: number;
  proton_tool: string;
}

interface RuntimeRepairPackage {
  package_id: string;
  label: string;
  description: string;
  default_selected: boolean;
  global_available: boolean;
  size_bytes: number;
  source_hint?: string;
}

interface RuntimeRepairResult {
  game_id: string;
  game_title: string;
  install_path: string;
  package_id: string;
  package_label: string;
  status: string;
  reason: string;
  message: string;
  source_type: string;
  source_path: string;
  proton_tool: string;
  app_id: number;
  return_code: number;
  duration_ms: number;
  log_excerpt?: string;
}

interface RuntimeRepairLastResult {
  stage: string;
  reason: string;
  message: string;
  started_at: number;
  finished_at: number;
  duration_seconds: number;
  total_games: number;
  processed_games: number;
  total_steps: number;
  completed_steps: number;
  succeeded_steps: number;
  skipped_steps: number;
  failed_steps: number;
  results: RuntimeRepairResult[];
}

interface RuntimeRepairState {
  stage: string;
  message: string;
  reason: string;
  running: boolean;
  progress: number;
  total_games: number;
  processed_games: number;
  total_steps: number;
  completed_steps: number;
  succeeded_steps: number;
  skipped_steps: number;
  failed_steps: number;
  current_game_id: string;
  current_game_title: string;
  current_package_id: string;
  current_package_label: string;
  results: RuntimeRepairResult[];
  last_result: RuntimeRepairLastResult;
}

interface RuntimeRepairCandidatesData {
  games: RuntimeRepairCandidate[];
  ready_count: number;
  total_count: number;
}

interface RuntimeRepairPackagesData {
  packages: RuntimeRepairPackage[];
  default_package_ids: string[];
}

interface RuntimeRepairStatusData {
  state: RuntimeRepairState;
}

interface RuntimeRepairStartData {
  started: boolean;
  message: string;
  state?: RuntimeRepairState;
}

interface PluginReleaseDownloadState {
  stage: string;
  message: string;
  reason: string;
  running: boolean;
  progress: number;
  current_version: string;
  latest_version: string;
  release_name: string;
  published_at: string;
  asset_name: string;
  has_update: boolean;
  target_path: string;
  download_url: string;
  html_url: string;
  downloaded_bytes: number;
  total_bytes: number;
}

interface PluginReleaseCheckData {
  checked: boolean;
  has_update: boolean;
  message: string;
  state: PluginReleaseDownloadState;
}

interface PluginReleaseDownloadStartData {
  accepted: boolean;
  message: string;
  state: PluginReleaseDownloadState;
}

interface PluginReleaseDownloadStatusData {
  state: PluginReleaseDownloadState;
}

interface PluginReleaseDownloadPayload {
  download_dir?: string;
  asset_url?: string;
  asset_name?: string;
}

interface CloudSaveUploadItem {
  provider?: string;
  game_id: string;
  game_title: string;
  game_key: string;
  status: string;
  reason: string;
  cloud_path: string;
  source_paths?: string[];
  diagnostics?: Record<string, unknown>;
}

interface CloudSaveLastResult {
  provider?: string;
  stage: string;
  reason: string;
  message: string;
  started_at: number;
  finished_at: number;
  timestamp: string;
  total_games: number;
  processed_games: number;
  uploaded: number;
  skipped: number;
  failed: number;
  results: CloudSaveUploadItem[];
  diagnostics?: Record<string, unknown>;
}

interface CloudSaveUploadState {
  provider?: string;
  stage: string;
  message: string;
  reason: string;
  running: boolean;
  progress: number;
  current_game: string;
  total_games: number;
  processed_games: number;
  uploaded: number;
  skipped: number;
  failed: number;
  results: CloudSaveUploadItem[];
  last_result: CloudSaveLastResult;
}

interface CloudSaveUploadStartData {
  accepted: boolean;
  message: string;
  state: CloudSaveUploadState;
}

interface CloudSaveUploadStatusData {
  state: CloudSaveUploadState;
}

interface CloudSaveRestoreEntry {
  entry_id: string;
  entry_name: string;
  archive_rel_path?: string;
  file_count?: number;
}

interface CloudSaveRestoreVersion {
  version_name: string;
  timestamp: number;
  display_time: string;
  size_bytes: number;
  file_id?: string;
}

interface CloudSaveRestoreGameOption {
  game_id: string;
  game_title: string;
  game_key: string;
  versions: CloudSaveRestoreVersion[];
  available: boolean;
  reason: string;
}

interface CloudSaveRestoreOptionsData {
  games: CloudSaveRestoreGameOption[];
  updated_at: number;
}

interface CloudSaveRestoreEntriesData {
  game_id: string;
  game_key: string;
  game_title: string;
  version_name: string;
  entries: CloudSaveRestoreEntry[];
}

interface CloudSaveRestorePlanData {
  accepted: boolean;
  plan_id?: string;
  message: string;
  reason: string;
  requires_confirmation: boolean;
  conflict_count: number;
  conflict_samples: string[];
  target_candidates: string[];
  selected_target_dir: string;
  selected_entry_ids: string[];
  available_entries: CloudSaveRestoreEntry[];
  restorable_files: number;
  restorable_entries: number;
}

interface CloudSaveRestoreApplyData {
  status: string;
  reason: string;
  message: string;
  target_dir: string;
  restored_files: number;
  restored_entries: number;
  conflicts_overwritten: number;
}

interface CloudSaveRestoreResultItem {
  entry_id: string;
  entry_name: string;
  status: string;
  reason: string;
  file_count: number;
}

interface CloudSaveRestoreLastResult {
  status: string;
  reason: string;
  message: string;
  target_dir: string;
  restored_files: number;
  restored_entries: number;
  conflicts_overwritten: number;
  results: CloudSaveRestoreResultItem[];
}

interface CloudSaveRestoreState {
  stage: string;
  message: string;
  reason: string;
  running: boolean;
  progress: number;
  target_game_id: string;
  target_game_title: string;
  target_game_key: string;
  target_version: string;
  selected_entry_ids: string[];
  selected_target_dir: string;
  requires_confirmation: boolean;
  conflict_count: number;
  conflict_samples: string[];
  restored_files: number;
  restored_entries: number;
  results: CloudSaveRestoreResultItem[];
  last_result: CloudSaveRestoreLastResult;
}

interface CloudSaveRestoreStatusData {
  state: CloudSaveRestoreState;
}

interface LocalSaveImportGameOption {
  game_id: string;
  game_title: string;
  game_key: string;
  platform: string;
  emulator_id: string;
  switch_title_id?: string;
  install_path?: string;
  updated_at: number;
}

interface LocalSaveImportCandidatesData {
  games: LocalSaveImportGameOption[];
  total_count: number;
}

interface LocalSaveImportPlanData {
  accepted: boolean;
  plan_id?: string;
  message: string;
  reason: string;
  requires_confirmation: boolean;
  conflict_count: number;
  conflict_samples: string[];
  target_candidates: string[];
  selected_target_dir: string;
  restorable_files: number;
  restorable_entries: number;
}

interface LocalSaveImportApplyData {
  status: string;
  reason: string;
  message: string;
  target_dir: string;
  imported_files: number;
  imported_entries: number;
  conflicts_overwritten: number;
}

interface LocalSaveBackupItem {
  source_path: string;
  backup_path: string;
  file_count: number;
}

interface LocalSaveBackupApplyData {
  status: string;
  reason: string;
  message: string;
  game_id: string;
  game_key: string;
  game_title: string;
  install_path: string;
  backup_root: string;
  backup_dir: string;
  copied_entries: number;
  copied_files: number;
  items: LocalSaveBackupItem[];
}

interface UninstallInstalledPayload {
  game_id: string;
  install_path: string;
  delete_files: boolean;
  delete_proton_files?: boolean;
}

interface ImportTaskToSteamPayload {
  task_id: string;
  exe_rel_path: string;
}

interface LibraryContextMenuStateData {
  managed: boolean;
  reason?: string;
  message?: string;
  app_id?: number;
  game_id?: string;
  title?: string;
  install_path?: string;
  platform?: string;
  steam_app_id?: number;
  can_uninstall?: boolean;
  can_reimport?: boolean;
  needs_reimport?: boolean;
  reimport_reason?: string;
}

type SteamGameContextMenuLevel = "root" | "freedeck";

interface SteamGameContextMenuViewState {
  level: SteamGameContextMenuLevel;
  appId: number;
  title: string;
}

const STEAM_GAME_CONTEXT_MENU_VIEW_STATE = new WeakMap<object, SteamGameContextMenuViewState>();

interface LibraryGameTimeStatsData {
  managed: boolean;
  reason?: string;
  message?: string;
  app_id?: number;
  game_id?: string;
  title?: string;
  my_playtime_seconds?: number;
  my_playtime_text?: string;
  my_playtime_active?: boolean;
  last_played_at?: number;
  cloud_save_last_uploaded_at?: number;
}

interface CatalogVersionData {
  date: string;
  csv_path?: string;
}

interface CatalogUpdateData extends CatalogVersionData {
  updated: boolean;
  latest_date?: string;
  message?: string;
}

interface CatalogItem {
  game_id: string;
  title: string;
  title_zh?: string;
  title_en?: string;
  version?: string;
  file_name?: string;
  install_path?: string;
  source_path?: string;
  status?: string;
  platform: string;
  category_parent: string;
  categories: string;
  down_url: string;
  pwd?: string;
  openpath?: string;
  open_path?: string;
  size_bytes: number;
  size_text?: string;
  install_size_bytes?: number;
  install_size_text?: string;
  app_id: number;
  square_cover_url?: string;
  cover_url?: string;
  cover?: string;
  image_url?: string;
  image?: string;
  pic_url?: string;
  pic?: string;
  thumbnail?: string;
  poster?: string;
  proxy_cover_url?: string;
  proxy_square_cover_url?: string;
  remote_cover_url?: string;
  remote_square_cover_url?: string;
  display_cover_url?: string;
  preview_cover_url?: string;
  cover_candidates?: string[];
  play_later_id?: string;
  play_later_added_at?: number;
  play_later_updated_at?: number;
  playtime_seconds?: number;
  playtime_text?: string;
  playtime_sessions?: number;
  playtime_last_played_at?: number;
}

interface CatalogListData {
  total: number;
  page: number;
  page_size: number;
  items: CatalogGroup[];
  stale?: boolean;
  refreshing?: boolean;
}

interface PlayLaterListData {
  total: number;
  items: CatalogGroup[];
}

interface InstalledLibraryListData {
  total: number;
  items: Array<CatalogGroup | CatalogItem>;
}

interface BottlesPocGameOption {
  game_key: string;
  game_id: string;
  game_title: string;
  install_path: string;
  exe_candidate_count: number;
  primary_exe_rel?: string;
  updated_at?: number;
}

interface BottlesPocStatusData {
  flatpak_available: boolean;
  flatpak_path: string;
  bottles_app_id: string;
  bottles_installed: boolean;
  bottles_cli_ok: boolean;
  health_ok: boolean;
  install_dir?: string;
  download_dir?: string;
  bottle_names: string[];
  pc_games: BottlesPocGameOption[];
  commands?: Record<string, string>;
  diagnostics?: Record<string, unknown>;
  message?: string;
}

interface BottlesPocPlanData {
  game_key: string;
  game_id: string;
  game_title: string;
  install_path: string;
  shortcut_ok: boolean;
  shortcut_exe_path: string;
  exe_candidates: string[];
  selected_exe_rel: string;
  selected_exe_path: string;
  architecture: string;
  suggested_bottle_name: string;
  suggested_bottle_arch: string;
  commands: Record<string, string>;
  permission_commands: string[];
  warnings?: string[];
}

interface BottlesPocLegacyGameOption {
  game_key: string;
  game_id: string;
  title: string;
  install_path: string;
  steam_app_id: number;
  exe_path: string;
  repaired?: boolean;
}

interface BottlesPocLegacyCandidatesData {
  total: number;
  items: BottlesPocLegacyGameOption[];
}

interface CatalogCoverData {
  cover_url: string;
  square_cover_url: string;
  source: string;
  matched_title: string;
  app_id: number;
  protondb_tier: string;
  cached?: boolean;
}

interface PersistentEmulatorLibraryCoverCacheEntry extends CatalogCoverData {
  updated_at: number;
}

interface PersistentEmulatorLibraryCoverCachePayload {
  version: number;
  entries: Record<string, PersistentEmulatorLibraryCoverCacheEntry>;
}

interface InstallPlanFile {
  file_id: string;
  name: string;
  size: number;
  is_folder: boolean;
}

interface InstallPlanData {
  game_id: string;
  game_title: string;
  openpath: string;
  provider: string;
  share_url: string;
  steam_app_id: number;
  share_code?: string;
  share_id?: string;
  pwd?: string;
  download_dir: string;
  install_dir: string;
  required_download_bytes: number;
  required_install_bytes: number;
  required_download_human: string;
  required_install_human: string;
  free_download_bytes: number;
  free_install_bytes: number;
  free_download_human: string;
  free_install_human: string;
  download_dir_ok: boolean;
  install_dir_ok: boolean;
  can_install: boolean;
  file_count: number;
  files: InstallPlanFile[];
  provider_notice?: string;
  compat_tool?: string;
  compat_tool_source?: string;
  compat_recommended_runtime?: string;
  compat_tool_display?: string;
}

interface StartInstallData {
  plan: InstallPlanData;
  tasks: TaskItem[];
}

interface FreedeckAboutAssetsData {
  playability_qr?: string;
  support_image?: string;
}

interface LibraryCatalogRequest {
  query?: string;
  page?: number;
  page_size?: number;
  sort_mode?: LibrarySortMode;
  force_refresh?: boolean;
}

interface LibraryCoverRequest {
  game_id: string;
  title?: string;
  categories?: string;
}

interface PrepareInstallPayload {
  game_id: string;
  share_url?: string;
  file_ids?: string[];
  steam_app_id?: number;
  download_dir?: string;
  install_dir?: string;
}

interface StartInstallPayload extends PrepareInstallPayload {
  split_count?: number;
}

interface PlayLaterItemPayload {
  item: Partial<CatalogItem> | null;
}

interface PlayLaterRemovePayload {
  item_id: string;
}

interface ResourcePoolReactionPayload {
  game_id: string;
}

interface ResourcePoolSubmitPayload {
  name: string;
  english_name?: string;
  access_code?: string;
  share_user_version?: string;
  platform: string;
  share_url: string;
  executable_name?: string;
}

interface ResourcePoolReactionStateData {
  game_id: string;
  record_id?: string;
  reaction_type?: number;
  count: number;
  liked: boolean;
  can_react: boolean;
  login_ok: boolean;
  login_reason?: string;
  login_source?: string;
  message?: string;
  diagnostics?: Record<string, unknown>;
}

interface ResourcePoolSubmitResultData {
  record_id?: string;
  record_ids?: string[];
  table_id?: string;
  view_id?: string;
  queue_idle?: boolean;
  message?: string;
}

const getTianyiPanelState = callable<[Record<string, unknown>?], ApiResponse<PanelState>>("get_tianyi_panel_state");
const getTianyiPlayHistoryShowcase = callable<[], ApiResponse<PlayHistoryShowcaseData>>("get_tianyi_play_history_showcase");
const getTianyiPlayHistoryShowcaseMedia = callable<
  [{ game_id?: string; title?: string; steam_app_id?: number }],
  ApiResponse<PlayHistoryShowcaseMediaData>
>("get_tianyi_play_history_showcase_media");
const getFreedeckAboutAssets = callable<[], ApiResponse<FreedeckAboutAssetsData>>("get_freedeck_about_assets");
const getTianyiLibraryUrl = callable<[], ApiResponse<UrlResponse>>("get_tianyi_library_url");
const getTianyiLoginUrl = callable<[], ApiResponse<UrlResponse>>("get_tianyi_login_url");
const getQqdocsLoginUrl = callable<[], ApiResponse<UrlResponse>>("get_qqdocs_login_url");
const getBaiduLoginUrl = callable<[], ApiResponse<UrlResponse>>("get_baidu_login_url");
const getQuarkLoginUrl = callable<[], ApiResponse<UrlResponse>>("get_quark_login_url");
const getBaiduOpenapiAuthorizeUrl = callable<[], ApiResponse<UrlResponse>>("get_baidu_openapi_authorize_url");
const getBaiduAlistAuthorizeUrl = callable<[], ApiResponse<UrlResponse>>("get_baidu_alist_authorize_url");
const getCtfileLoginGuideUrl = callable<[], ApiResponse<UrlResponse>>("get_ctfile_login_guide_url");
const getTianyiCatalogVersion = callable<[], ApiResponse<CatalogVersionData>>("get_tianyi_catalog_version");
const updateTianyiCatalog = callable<[], ApiResponse<CatalogUpdateData>>("update_tianyi_catalog");
const listTianyiCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_catalog");
const listTianyiResourcePoolCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>(
  "list_tianyi_resource_pool_catalog",
);
const listTianyiEmulatorCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_emulator_catalog");
const listTianyiSwitchCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_switch_catalog");
const listTianyiPs1Catalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_ps1_catalog");
const listTianyiPs2Catalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_ps2_catalog");
const listTianyiPs3Catalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_ps3_catalog");
const listTianyiPspCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_psp_catalog");
const listTianyi3dsCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_3ds_catalog");
const listTianyiGbaCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_gba_catalog");
const listTianyiMdCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_md_catalog");
const listTianyiNdsCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_nds_catalog");
const listTianyiFcCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_fc_catalog");
const listTianyiArcadeCatalog = callable<[LibraryCatalogRequest?], ApiResponse<CatalogListData>>("list_tianyi_arcade_catalog");
const listTianyiPlayLaterItems = callable<[], ApiResponse<PlayLaterListData>>("list_tianyi_play_later_items");
const listTianyiInstalledLibraryItems =
  callable<[], ApiResponse<InstalledLibraryListData>>("list_tianyi_installed_library_items");
const listTianyiPcNoLicenseRepairCandidates = callable<[], ApiResponse<BottlesPocLegacyCandidatesData>>(
  "list_tianyi_pc_no_license_repair_candidates",
);
const getTianyiBottlesPocStatus = callable<[], ApiResponse<BottlesPocStatusData>>("get_tianyi_bottles_poc_status");
const planTianyiBottlesPocForGame = callable<
  [{ game_key?: string }],
  ApiResponse<BottlesPocPlanData>
>("plan_tianyi_bottles_poc_for_game");
const resolveTianyiCatalogCover = callable<[LibraryCoverRequest], ApiResponse<CatalogCoverData>>("resolve_tianyi_catalog_cover");
const prepareTianyiInstall = callable<[PrepareInstallPayload], ApiResponse<InstallPlanData>>("prepare_tianyi_install");
const startTianyiInstall = callable<[StartInstallPayload], ApiResponse<StartInstallData>>("start_tianyi_install");
const addTianyiPlayLaterItem = callable<[PlayLaterItemPayload], ApiResponse<Record<string, unknown>>>("add_tianyi_play_later_item");
const removeTianyiPlayLaterItem = callable<[PlayLaterRemovePayload], ApiResponse<Record<string, unknown>>>("remove_tianyi_play_later_item");
const getTianyiResourcePoolReactionState = callable<
  [ResourcePoolReactionPayload],
  ApiResponse<ResourcePoolReactionStateData>
>("get_tianyi_resource_pool_reaction_state");
const toggleTianyiResourcePoolReaction = callable<
  [ResourcePoolReactionPayload],
  ApiResponse<ResourcePoolReactionStateData>
>("toggle_tianyi_resource_pool_reaction");
const submitTianyiResourcePoolEntry = callable<
  [ResourcePoolSubmitPayload],
  ApiResponse<ResourcePoolSubmitResultData>
>("submit_tianyi_resource_pool_entry");
const reloadPluginBackend = deckyCallable<[string], unknown>("loader/reload_plugin");
const setTianyiSettings = callable<[SettingsPayload], ApiResponse<SettingsState>>("set_tianyi_settings");
const updateScreenOffDownloadMode = callable<[ScreenOffDownloadPayload], ApiResponse<ScreenOffDownloadState>>(
  "update_screen_off_download_mode",
);
const SWITCH_EMULATOR_PACKAGE_GAME_ID = "switch_emulator";
const PS1_EMULATOR_PACKAGE_GAME_ID = "ps1_emulator";
const PS2_EMULATOR_PACKAGE_GAME_ID = "ps2_emulator";
const PS3_EMULATOR_PACKAGE_GAME_ID = "ps3_emulator";
const PSP_EMULATOR_PACKAGE_GAME_ID = "psp_emulator";
const GBA_EMULATOR_PACKAGE_GAME_ID = "gba_emulator";
const THREEDS_EMULATOR_PACKAGE_GAME_ID = "3ds_emulator";
const NDS_EMULATOR_PACKAGE_GAME_ID = "nds_emulator";
const FC_EMULATOR_PACKAGE_GAME_ID = "fc_emulator";
const MD_EMULATOR_PACKAGE_GAME_ID = "md_emulator";
const STORE_PLUGIN_NAME = "DeckyStore";
const RESOURCE_POOL_SUBMIT_QR_IMAGE = [
  "iVBORw0KGgoAAAANSUhEUgAAAZAAAAGQCAYAAACAvzbMAAAQAElEQVR4Aezd0Xrbxq4GUP/n/d95n0wd1U5qcSBpRM6Qq18YKSYEYBbU4orN//3PPwQIECBA",
  "4AmB//vwDwECBAgQeELAAnkCzUcIDBGQhMDiAhbI4gPUPgECBI4SsECOkleXAAECiwssvEAWl9c+AQIEFhewQBYfoPYJECBwlIAFcpS8ugQWFtA6gSZggTQF",
  "FwECBAg8LGCBPEzmAwQIECDQBCyQprD3pR4BAgROIGCBnGCIjkCAAIEjBCyQI9TVJEDgKAF1BwpYIAMxpSJAgMCVBCyQK03bWQkQIDBQwAIZiHmFVM5IgACB",
  "m4AFcpPwSoAAAQIPCVggD3EJJkCAwFEC89W1QOabiY4IECCwhIAFssSYNEmAAIH5BCyQ+Waio/cIyEqAwGABC2QwqHQECBC4ioAFcpVJOycBAgQGC5QXyOC6",
  "0hEgQIDA4gIWyOID1D4BAgSOErBAjpJXl0BZQCCBOQUskDnnoisCBAhML2CBTD8iDRIgQGBOgd0XSJKPZNdrynqjvg7JOMtVe0rmM6haJv3eq7lGxSX9npJx",
  "Mav2nYwzSMblGuVZybP7Aqk0JYYAAQIE5hewQOafkQ4JrCug81MLWCCnHq/DESBA4H0CFsj7bGUmQIDAqQUskKnHqzkCBAjMK2CBzDsbnREgQGBqAQtk6vFo",
  "jgCBowTU7QtYIH0jEQQIECDwg4AF8gOKHxEgQIBAX2DaBfK///3vY8WrTz42YqTRqM7+6akwv0q9pP+EbiVPi6n0lYypl/TzJGltda8ku/7fFLoNDQ5I+ucb",
  "WbLyPZgxZqTBqFzTLpBRB5SHAAECBN4jYIG8x1VWAgQIHCWwW10LZDdqhQgQIHAuAQvkXPN0GgIECOwmYIHsRq3QKgL6JECgJmCB1JxEESBAgMBfAhbIXyD+",
  "SIAAAQI1gfELpFZXFAECBAgsLrD0Akn6DyAl42L2nnUyrvdkv1xVp1EPa1XrJX2Daq5eXPVsvTztfiVXi6tclVwjY0b1VMkzMibpf1eScTEje98z19ILZE8o",
  "tQgsIKBFArsKWCC7citGgACB8whYIOeZpZMQIEBgVwEL5Bu3twQIECBQF7BA6lYiCRAgQOCbgAXyDcNbAgSOElB3RQELZMWp6ZkAAQITCFggEwxBCwQIEFhR",
  "wAJZcWrfev790NfH1uu38JffbtW53Xu5yLcESf9hrVvd3uu3tNO87fXc7id9g5EHSvr1klrMyL7kmk/AAplvJjoiQIDAEgIWyBJj0iQBAtMKXLgxC+TCw3d0",
  "AgQIvCJggbyi57MECBC4sIAFcuHhz3F0XRAgsKqABbLq5PRNgACBgwUskIMHoDwBAgSOEni1rgXyqqDPEyBA4KICFshFB+/YBAgQeFXAAnlV8ODPJ/0ngtvT",
  "zKOupF+vSpL0c1X6rtYbHreRMOmfLanFbJQ57FZlLtWYww6h8MsCFsjLhBIQIEDgmgIWyDXn7tQECBB4WeDABfJy7xIQIECAwIECFsiB+EoTIEBgZQELZOXp",
  "6Z3AkwI+RmCEgAUyQlEOAgQIXFDAArng0B2ZAAECIwQskGcUfYYAAQIEPpZeINUHlUbFrfp9ScY9sFax3Nsp2fd8Sb9exanFVKxa3Kgr6fde6Snp50nGxVR6",
  "GhkzyruaZ2Tve+ZaeoHsCaUWAQJTCGhiIgELZKJhaIUAAQIrCVggK01LrwQIEJhIwAKZaBh7tKIGAQIERglYIKMk5SFAgMDFBCyQiw3ccQkQOErgfHUtkPPN",
  "1IkIECCwi4AFsguzIgQIEDifwLQLJBn3EFKyX669vyKVB5VG9pT0LUfW+5br5bcVq6R/vlF5knyMyvUyzrcElZ6+hW++HZlrs9ADN5P+jJP5Yh444m6h0y6Q",
  "3QQUIkCAAIGnBCyQp9h8iAABAhcSuHNUC+QOjB8TIECAwLaABbLt4y4BAgQI3BGwQO7A+DGBcQIyETingAVyzrk6FQECBN4uYIG8nVgBAgQInFNghQVyTnmn",
  "IkCAwOICFsjiA9Q+AQIEjhLYfYFUnky9QsyeA696Jv2nbyt9J/08Se0p7Eq9akzS76uaa1RcMqanpJ8nSantJB/J7+vO68jvVCVXpfFKnivEVKxGxey+QEY1",
  "Lg8BAgQIHCtggRzrrzoBAgSWFbBA3jo6yQkQIHBeAQvkvLN1MgIECLxVwAJ5K6/kBAgcJaDu+wUskPcbq0CAAIFTClggpxyrQxEgQOD9AhbI+43XrKBrAgQI",
  "dAR2XyDJ9gNKyef9Tt//3E4+Y5P1Xv85QOe3ykNPnRQP3d67XqW5pD/bSp4WUzlfJSbp91TJ02JaX72rxc12JX2DJL2jDb2fpPsAZDJnzFCIHZPtvkB2PJtS",
  "BAgQWFFgmZ4tkGVGpVECBAjMJWCBzDUP3RAgQGAZAQtkmVFptCogjgCBfQQskH2cVSFAgMDpBCyQ043UgQgQILCPwH8XyD51VSFAgACBxQUskMUHqH0CBAgc",
  "JbD7Aqk+EJX0H/jZG63aeyUuGXO+pJ8nqcXs7Zn0+6r0VPFuMZVcSb+nlqt3Jf08Sf5u6cc/J+k+IPfjB3/4YTImV+/8t/s/tPCfHyVjevpP4kl+cLPYek3W",
  "NNh9gUwyU20QIECAwIsCFsiLgD5OgACBqwqcaoFcdYjOTYAAgSMELJAj1NUkQIDACQQskBMM0REIHC+ggysKWCBXnLozEyBAYICABTIAUQoCBAhcUcACmWPq",
  "uiBAgMByAtMukK2Hbm73Ktq32N5rJVfSf9gnqcX0+mn3Kz1VYlquypX0ex9Zr5KrEpP0+05qMaPqVbxHxlT6bjGVmknfquWqXJV6lZhk355Gnq2SqxKT9A2S",
  "VFINi5l2gQw7oUQECBDYEnDvaQEL5Gk6HyRAgMC1BSyQa8/f6QkQIPC0gAXyNJ0Pfgr4nQCBqwpYIFedvHMTIEDgRQEL5EVAHydAgMBRAkfXtUCOnoD6BAgQ",
  "WFTAAll0cNomQIDA0QIWyNETUP84AZUJEHhJYPcFkqT713MmtZjKE6xVnVG5KnlaTNI/Y7X3UXGtrxFXtZ9KrUquSp4WMypXJU/Sn28yLqbSU4tJ+jWbVe9K",
  "+nmStJLdK0n3vwm9ftr9bqHfAUm/3u/Q3V5a/71rt2YeKLT7AnmgN6EECBAgMLHACwtk4lNpjQABAgTeLmCBvJ1YAQIECJxTwAI551yd6uQCjkdgBgELZIYp",
  "6IEAAQILClggCw5NywQIEJhB4JoLZAZ5PRAgQGBxAQtk8QFqnwABAkcJ7L5Aeg/L3O6PAkn6Dw0lGVWu+0BUkn9iKgWTz9jk/uuoPMn9Gslj9yo9tZikn7fF",
  "nfm6fd+3Xkeef6vO7V7y1rk8dZxkXE+3c269VppM+j0lqaT6578JSTZfS4l2Dtp9gex8PuUIECBA4E0CFsibYKUlQIDA2QUskMUmrF0CBAjMImCBzDIJfRAg",
  "QGAxAQtksYFplwCBowTU/VvAAvlbxJ8JECBAoCRggZSYBBEgQIDA3wIWyN8i/vwuAXkJEDiZwO4LJNl+WCb5vL/1kM/tXvIZm9x/HTmvW92ZXkeer5Krcvbk",
  "/jySr3uVXJWekq+cyf33lXrJ/c8nn/cqeaoxlfNVciWfvSXbr6PqVXpqMZV6lZiWa9SVbBsl+RhVq+XZ+3yVeqNidl8goxqXhwABAgSKAm8Ks0DeBCstAQIE",
  "zi5ggZx9ws5HgACBNwlYIG+ClfZMAs5CgMBPAhbITyp+RoAAAQJdAQukSySAAAECBH4S2GOB/FTXzwgQIEBgcQELZPEBap8AAQJHCVggR8mrS2APATUIvFFg",
  "9wXSnsysXJUzV/JUY5L+06mVnpJ+nmRcTKWnWWOSvkOl9+qMK7kqMUm/76QWM6re3gaVvltM0ndocSOupF8rSalUks2/Xjap368UTOr5ku3YSr1RMbsvkFGN",
  "y0OAAAECxwpYIJv+bhIgQIDAPQEL5J6MnxMgQIDApoAFssnjJgECRwmoO7+ABTL/jHRIgACBKQUskCnHoikCBAjML2CBzD+j5zr0KQIECLxZwAJ5M7D0BAgQ",
  "OKvA6RdIsv3QTfJ5v/IgVuVLUMnTYkbmavn2uip9j4ypnGvlepXeRxokn9/35P5rpafk/ueTr3uVXJXzJV85k5/fV2qNjNno++P7vZE1Z8t1+gUyG7h+CBAg",
  "cBYBC+Qsk3QOAgQI7CxggewMrlxfQAQBAmsIWCBrzEmXBAgQmE7AApluJBoiQIDAUQKP1bVAHvMSTYAAAQK/BSyQ3xBeCBAgQOAxAQvkMS/RBLYE3CNwKYGl",
  "F0jy8wNFydfPvz/Qs/W+MvXkK2/y2vutXm73Kj1VYpLXek0e+3ylpxZzO+fWa9Kv3XKNupJ+va1+b/eq/ST9ekk/plpvVNztnL3XSr2kf75enXa/Uqsa0/L1",
  "rmquZMz5ev3c7lf7GhG39AIZASAHAQIECDwnMNUCee4IPkWAAAECRwhYIEeoq0mAAIETCFggJxiiIxB4XUAGAo8LWCCPm/kEAQIECPwSsEB+IfhFgAABAo8L",
  "WCCPm/30CT8jQIDA5QQskMuN3IEJECAwRsACGeMoCwECRwmoe5jA7gsk6T+VmdRibk9ebr0mtVyjJrDVy/d7Sb+vSk/JmDyt1vf+XnnfclWuZEzvST9PkkpL",
  "f/xVpPcMKonuffZdP6/01GIq9ZN8JGOuVrN3jeqpV+d2v1LvFrv1mtSMtnLc7iX9XLfYmV53XyAzHV4vBAgQIPC8gAXyvN1JPukYBAgQeE7AAnnOzacIECBw",
  "eQEL5PJfAQAECBwlsHpdC2T1CeqfAAECBwlYIAfBK0uAAIHVBSyQ1Sd45f6dnQCBQwUskEP5FSdAgMC6AtMukMrDPkn/4ZtKnhaT9HNVxpz08yQpPbCW9HO1",
  "3ntXpe8Wk/TrJf2YXj9H3U/6vTeHEVfSr5XUYir9JLVcST+uUm9kTDKmp+r3KhlTr2pQ6auSK+n3naSSakTMPzmmXSD/dOc3AgQIEJhWwAKZdjQaI0CAwNwC",
  "Fsjc89HdSQUci8AZBCyQM0zRGQgQIHCAgAVyALqSBAgQOIPAmgvkDPLOQIAAgcUFLJDFB6h9AgQIHCVggRwlry6BNQV0TeBfgd0XSOWhmhbzb4cbb1pc70pS",
  "+tvVNsr8e6tX65H7Sb+vSr5kTJ5KrRbzL8bGm6TfU1KL2Sjz761k31z/Ft5406wq10aKt9yq9FSJGdncqvUqfbeYilWL612VPHvH7L5A9j6gegQIECDwHgEL",
  "5D2ud7O6QYAAgbMIWCBnmaRzECBAYGcBC2RncOUIEDhKQN3RAhbIaFH5CBAgcBEBC+Qig3ZMAgQIjBawQEaLnjefkxEgQOAPAQvkDw5/IECAAIGqwO4LJJnv",
  "oa+G1XuIp91vcb0rGXe+Xq12v/XVu1rcqKtXa/T9St8ja1bqVWKS2veg0nvSz1XpqcUk/VxJP6blGnUlY+ol/TxJSm0n6T6AXEr0KygZkOtXnsp3pcX8OIrG",
  "cQAADXBJREFUCt3t1+4LZLeTKUSAAAECbxWwQN7KKzkBAgTOK2CBnHe2TvavgDcECLxDwAJ5h6qcBAgQuICABXKBITsiAQIE3iFQWSDvqCsnAQIECCwuYIEs",
  "PkDtEyBA4CgBC+QoeXUJVATEEJhYwAKZeDhaI0CAwMwC0y6QpP/0ZnvqctSV9Osl/ZhR/bQ8Sb/eyC9XMqZe0s+TZFjrSbpPDSe1mObeu4Y1/itR0u+r10+7",
  "/ytV6VeL7V2VRL0cj9xftV7Sn12Sj4pFxWDGmGkXyBgsWQgQIEDgXQIWyLtk5SVAgMDJBSyQkw/Y8QgcJaDu+QUskPPP2AkJECDwFgEL5C2skhIgQOD8AhbI",
  "rDPWFwECBCYXsEAmH5D2CBAgMKuABTLrZPRFgMBRAuoWBU6/QJLawz4Vr8oDQUmtXtKP27texaASU+m7xVRyJWOcqvUqPVViWr3KVclVianUajGVXJWYpD+X",
  "pBbT+updST9Xpe8Wk/RzJf2YlmvUlfTrJbWYUT1V8px+gVQQxBAgQIDA4wIWyONmPtERcJsAgWsIWCDXmLNTEiBAYLiABTKcVEICBAgcJbBvXQtkX2/VCBAg",
  "cBoBC+Q0o3QQAgQI7CtggezrrdrcArojQOABAQvkASyhBAgQIPAlMO0C6T1Y1O4n/QdrWlzl+iK5/y4ZV29UT/e7ffxOpaekb/B45Xk+kcx3vmS+nirflWpM",
  "0j9fJdfe36JKTy2m0leLG3VV6o2KGbpARjUlDwECBAjML2CBzD8jHRIgQGBKAQtkyrFoisCjAuIJ7C9ggexvriIBAgROIWCBnGKMDkGAAIH9BSyQT3O/EyBA",
  "gMCDAhbIg2DCCRAgQOBTwAL5dPA7AQJHCai7rIAFsuzoNE6AAIFjBXZfINWnLZP+06kj6ap99eKSft9JSq0n+Ui2r14/7X6pWDGo5etdxVTdsyX56NVq95Nt",
  "o+TzfosdcVXPNyqu0nPyecZk+7XS06r1KmdrMZXzVWJarsqVbM8kSSVN6d+XpJarVLAQtPsCKfQk5CEBwQQIEDhGwAI5xl1VAgQILC9ggSw/QgcgQOAogavX",
  "tUCu/g1wfgIECDwpYIE8CedjBAgQuLqABXL1b8CR51ebAIGlBSyQpceneQIECBwnYIEcZ68yAQIEjhIYUnf3BZKk9EDMkNP9SpKMq5f0c1UeQGoxv1rr/mpx",
  "vaub5IGApH++B9J1Q3tna/eTfk8trnIl/VxJP6Z7sF8BST9Pkl+R/V9Juv/OVM7fYpJ+rqQf03JVrqSfK+nH7Fkr6feT1GMqvfe/BR+lh2pbrUquUTG7L5BR",
  "jctDgAABAscKWCDH+qu+qIC2CRD4+LBAfAsIECBA4CkBC+QpNh8iQIAAgWMWCHcCBAgQWF7AAll+hA5AgACBYwQskGPcVSVwlIC6BIYJWCDDKCUiQIDAtQSm",
  "XSDtgZjeNeOoknQf+kpSaj1JKVeyHddzvN2vNJVs10rG3h/Z0+2cr74m/TNWa1TONzKm2lcvLukbJLW/UbJXq93f22BkvUqupOaZ9OMq9UbFTLtARh1wdB75",
  "CBAgQOBTwAL5dPA7AQIECDwoYIE8CCacAIGjBNSdTcACmW0i+iFAgMAiAhbIIoPSJgECBGYTsEBmm8j7+pGZAAECQwUskKGckhEgQOA6AhbIdWbtpAQIHCVw",
  "0roWyEkH61gECBB4t4AF8ls4GfOEZ3tqtnIl+9X7fcTuS6XvkTHdhooB1Z6SvnnSj6m0lfTzJKmkGhqTpPt/NxhasJAs6feU9GNGfg8KbQ/9K2arvVfiKr2P",
  "irFARknK80YBqQkQmFHAAplxKnoiQIDAAgIWyAJD0iIBAgSOEtiqa4Fs6bhHgAABAncFLJC7NG4QIECAwJaABbKl4x6BVwV8nsCJBSyQEw/X0QgQIPBOAQvk",
  "nbpyEyBA4MQCky+QbfnKQzXVmO1K9btJ/4GnJKWHkOpVtyOTWk9JP2670vp3K9+XyikreaoxlXojY5L+92DG3pN+30mGUSXpPpSZpFQvSTdXKdHOQUsvkJ2t",
  "lCNAgACBbwIWyDcMbwkQ+BLwjkBPwALpCblPgAABAj8KWCA/svghAQIECPQELJCe0LP3fY4AAQInF7BATj5gxyNAgMC7BCyQd8nKS4DAUQLq7iRggewErQwB",
  "AgTOJrD7ApnxAaQ21Gpfo+JazRFX0n8AaVTPLU/SrzfiXO/I0frvXcl85+v13O4n/b6T2gOsLV/vqs4n6fdVydXrZ/T9Sk97xyR9yyS7trX7Atn1dIo9JeBD",
  "BAgQqAhYIBUlMQQIECDwHwEL5D8kfkCAAIGjBNaqa4GsNS/dEiBAYBoBC2SaUWiEAAECawlYIGvNS7fbAu4SILCjgAWyI7ZSBAgQOJOABXKmaToLAQIEdhT4",
  "Y4HsUTdJ92/eSs4fU7Ee9XBUpdbImKQ2v5E198xVmcvIfpK+Z6WnFjOyr0quVrN3VfJUYpK+U5JKqlJM71y3+0m6/80rFZwwaPcFMqGBlggQIEDgCQEL5Ak0",
  "HyEwXkBGAusJWCDrzUzHBAgQmELAApliDJogQIDAegJnWSDryeuYAAECiwtYIIsPUPsECBA4SsACOUpeXQJnEXCOywpYIJcdvYMTIEDgNQEL5DU/nyZAgMBl",
  "BaZdILenOFd7ffybdP8TSf8J1mRczP1Ovu7sPY+vyvffJTWD+xm+7lTO9xV9/12yb09JrV7Sj7t/qq87ST9PUov5yvrau8rsWsxrVb4+ndTO12r2rq+sa72b",
  "doGsxahbAgQIXE/AArnezJ2YAIHfAl5eE7BAXvPzaQIECFxWwAK57OgdnAABAq8JWCCv+V37005PgMClBSyQS4/f4QkQIPC8gAXyvJ1PEiBA4CiBKepaIFOM",
  "QRMECBBYT2DpBZLUHuRJxsStN97PjnsPMd3uJ/s6Jf16nyfY/v3Wf+91O8vn3WRMT5/Z+r8n/XpJP6Z39tv9fke1iFu+3mstWz8q6Rsk42L6HX189M5+u5/0",
  "+6rUmzFm6QUyI6ie1hDQJQECrwtYIK8bykCAAIFLClgglxy7QxMgQOB1gecWyOt1ZSBAgACBxQUskMUHqH0CBAgcJWCBHCWvLoHnBHyKwDQCFsg0o9AIAQIE",
  "1hKwQNaal24JECAwjcDlFsg08oMauT2stPWa9B9kSlJ6MGpQ20PTJLXzVYpuOd7ujcrT8o3KVcnTYlrN3pXUPJN+XK9Wu9/62vNqNXvXyH56tdr9kfX2zGWB",
  "7KmtFgECBE4kYIGcaJiOQmBuAd2dTcACOdtEnYcAAQI7CVggO0ErQ4AAgbMJWCDrTFSnBAgQmErAAplqHJohQIDAOgIWyDqz0ikBAkcJqPujgAXyI4sfEiBA",
  "gEBPwALpCblPgAABAj8KWCA/svjhPYH21Gzv+u9nn/9Jr9Yj95P+k9NJP6ZymqSfJ0kl1UeSXa9SU8WgpN97ZYaVcpU8LWZUrqR/tiSVcsv+XyAskNJ4BREg",
  "QIDA3wIWyN8i/kyAAIETCbzzKBbIO3XlJkCAwIkFLJATD9fRCBAg8E4BC+SdunKvL+AEBAjcFbBA7tK4QYAAAQJbAhbIlo57BAgQIHBX4M0L5G5dNwgQIEBg",
  "cYGlF0h7KGjPa+9ZV86WpPuQWSVPi0n6uZJxMaM8k1pPlXrNoXeNytPqVHKNjGk1R1zVniq1KrkqeZJx34Okn6vS99ljll4gZx+O8xF4RcBnCbxbwAJ5t7D8",
  "BAgQOKmABXLSwToWAQIE3i1ggdwT9nMCBAgQ2BSwQDZ53CRAgACBewIWyD0ZPydA4CgBdRcRsEAWGZQ2CRAgMJuABTLbRPRDgACBRQSmXSBJ/0GeZL6YkXNP",
  "+uf7qd6zP6s8rFXJXcnTYiq5KjEt16irUq8Sk/Rnl2TKv4ku6fdeMWgxyZhcyZg8racZr2TN8027QGYcsp4IECBA4EvAAvmy8I4AAQIvClzr4xbItebttAQI",
  "EBgmYIEMo5SIAAEC1xKwQK4179lPqz8CBBYSsEAWGpZWCRAgMJOABTLTNPRCgACBowSeqGuBPIHmIwQIECDw8WGB+BYQIECAwFMCuy+QUU8Mr56nMq1RZ6zU",
  "qsZUejoiV7Xm++L+zFxxajF/furnP7W4UdfPFf786aha1Tx/Vv/5T9VclbifK/z500qeasyfmX/+UzVXJe7nCu/56e4L5D3HkJUAAQIE9hawQPYWV48AAQIn",
  "EZhlgZyE0zEIECBwHQEL5DqzdlICBAgMFbBAhnJKRmBBAS0TeFLAAnkSzscIECBwdQEL5OrfAOcnQIDAkwIWyJNwXx/zjgABAtcUsECuOXenJkCAwMsCFsjL",
  "hBIQIHCUgLrHClggx/qrToAAgWUFLJBlR6dxAgQIHCtggRzrf2x11QkQIPCCgAXyAp6PEiBA4MoCFsiVp+/sBAgcJXCKuhbIKcboEAQIENhfwALZ31xFAgQI",
  "nELAAjnFGK93CCcmQOB4AQvk+BnogAABAksKWCBLjk3TBAgQOErgq64F8mXhHQECBAg8IGCBPIAllAABAgS+BCyQLwvvCOwhoAaB0whYIKcZpYMQIEBgXwEL",
  "ZF9v1QgQIHAageUWyGnkHYQAAQKLC/w/AAAA//+2f8sQAAAABklEQVQDAGkRpJNOxaGzAAAAAElFTkSuQmCC",
].join("");
const RESOURCE_POOL_SUBMIT_QR_IMAGE_URL = `data:image/png;base64,${RESOURCE_POOL_SUBMIT_QR_IMAGE}`;
const listMediaMounts = callable<[], ApiResponse<{ mounts: StorageMount[] }>>("list_media_mounts");
const clearTianyiLogin = callable<[], ApiResponse<ClearLoginResponse>>("clear_tianyi_login");
const checkQqdocsLoginStateRpc = callable<[Record<string, unknown>?], ApiResponse<QqdocsLoginState>>("check_qqdocs_login_state");
const startBaiduLoginCapture = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>("start_baidu_login_capture");
const stopBaiduLoginCapture = callable<[], ApiResponse<Record<string, unknown>>>("stop_baidu_login_capture");
const clearBaiduLogin = callable<[], ApiResponse<ClearLoginResponse>>("clear_baidu_login");
const setQuarkCookie = callable<[Record<string, unknown>?], ApiResponse<ClearLoginResponse>>("set_quark_cookie");
const clearQuarkLogin = callable<[], ApiResponse<ClearLoginResponse>>("clear_quark_login");
const setBaiduOpenapiApp = callable<[Record<string, unknown>?], ApiResponse<BaiduOpenApiLoginState>>("set_baidu_openapi_app");
const exchangeBaiduOpenapiCode =
  callable<[Record<string, unknown>?], ApiResponse<BaiduOpenApiLoginState>>("exchange_baidu_openapi_code");
const clearBaiduOpenapiLogin = callable<[], ApiResponse<BaiduOpenApiLoginState>>("clear_baidu_openapi_login");
const exchangeBaiduAlistCode =
  callable<[Record<string, unknown>?], ApiResponse<BaiduAlistAuthLoginState>>("exchange_baidu_alist_code");
const clearBaiduAlistAuth = callable<[], ApiResponse<BaiduAlistAuthLoginState>>("clear_baidu_alist_auth");
const startBaiduOpenapiSpeedTest =
  callable<[], ApiResponse<Record<string, unknown>>>("start_baidu_openapi_speed_test");
const benchmarkBaiduAlistSpeedTest =
  callable<[], ApiResponse<Record<string, unknown>>>("benchmark_baidu_alist_speed_test");
const startBaiduAlistSpeedTest =
  callable<[], ApiResponse<Record<string, unknown>>>("start_baidu_alist_speed_test");
const benchmarkAlistBackendSpeedTest =
  callable<[], ApiResponse<Record<string, unknown>>>("benchmark_alist_backend_speed_test");
const startAlistBackendDownload =
  callable<[], ApiResponse<Record<string, unknown>>>("start_alist_backend_download");
const compareBaiduDownloadChannels =
  callable<[], ApiResponse<Record<string, unknown>>>("compare_baidu_download_channels");
const setCtfileToken = callable<[Record<string, unknown>?], ApiResponse<CtfileLoginState>>("set_ctfile_token");
const clearCtfileToken = callable<[], ApiResponse<CtfileLoginState>>("clear_ctfile_token");
const pauseTianyiTask = callable<[CancelTaskPayload], ApiResponse<Record<string, unknown>>>("pause_tianyi_task");
const resumeTianyiTask = callable<[CancelTaskPayload], ApiResponse<Record<string, unknown>>>("resume_tianyi_task");
const cancelTianyiTask = callable<[CancelTaskPayload], ApiResponse<Record<string, unknown>>>("cancel_tianyi_task");
const dismissTianyiTask = callable<[CancelTaskPayload], ApiResponse<Record<string, unknown>>>("dismiss_tianyi_task");
const forceClearAllTianyiTasks = callable<[], ApiResponse<Record<string, unknown>>>("force_clear_all_tianyi_tasks");
const cancelTianyiInstall = callable<[CancelTaskPayload], ApiResponse<Record<string, unknown>>>("cancel_tianyi_install");
const frontendDebugLog = callable<[FrontendDebugLogPayload], ApiResponse<Record<string, unknown>>>("frontend_debug_log");
const getTianyiLibraryContextMenuState = callable<
  [{ app_id?: string | number; title?: string }?],
  ApiResponse<LibraryContextMenuStateData>
>("get_tianyi_library_context_menu_state");
const reimportTianyiInstalledGame = callable<
  [{ game_id?: string; install_path?: string }],
  ApiResponse<Record<string, unknown>>
>("reimport_tianyi_installed_game");
const rebuildTianyiInstalledRecordsFromDisk = callable<[], ApiResponse<Record<string, unknown>>>(
  "rebuild_tianyi_installed_records_from_disk",
);
const COVER_DEBUG_EVENT_LIMIT = 24;
const REPORTED_LIBRARY_COVER_DEBUG_KEYS = new Set<string>();

function maybeReportLibraryCoverDebug(
  stage: string,
  item: Partial<CatalogItem> | null | undefined,
  candidates: string[],
  activeUrl: string,
  candidateIndex: number,
  extra: Record<string, unknown> = {},
): void {
  const mode = resolveCatalogLibraryMode(item);
  if (mode !== "gba" && mode !== "psp") return;
  const gameId = String(item?.game_id || "").trim();
  const title = String(item?.title || "").trim();
  if (!gameId && !title) return;
  const key = `${stage}:${mode}:${gameId || title}`;
  if (REPORTED_LIBRARY_COVER_DEBUG_KEYS.has(key)) return;
  if (REPORTED_LIBRARY_COVER_DEBUG_KEYS.size >= COVER_DEBUG_EVENT_LIMIT) return;
  REPORTED_LIBRARY_COVER_DEBUG_KEYS.add(key);
  void frontendDebugLog({
    message: `library_cover_${stage}`,
    details: {
      mode,
      game_id: gameId,
      title,
      candidate_index: Math.max(0, Number(candidateIndex || 0)),
      active_url: String(activeUrl || "").trim(),
      candidates: Array.isArray(candidates) ? candidates.slice(0, 5) : [],
      ...extra,
    },
  }).catch(() => undefined);
}
const pollTianyiKeyboardBridgeRequest = callable<[], ApiResponse<{ request?: KeyboardBridgeRequest | null }>>(
  "poll_tianyi_keyboard_bridge_request",
);
const resolveTianyiKeyboardBridgeRequest = callable<
  [{ request_id: string; ok: boolean; value: string; reason: string }],
  ApiResponse<Record<string, unknown>>
>("resolve_tianyi_keyboard_bridge_request");
const importTianyiTaskToSteam = callable<[ImportTaskToSteamPayload], ApiResponse<Record<string, unknown>>>(
  "import_tianyi_task_to_steam",
);
const restartSteam = callable<[], ApiResponse<Record<string, unknown>>>("restart_steam");
const listTianyiMissingSteamImports = callable<[], ApiResponse<MissingSteamImportListData>>(
  "list_tianyi_missing_steam_imports",
);
const reimportTianyiMissingSteamImports = callable<
  [Record<string, unknown>?],
  ApiResponse<MissingSteamImportRunData>
>("reimport_tianyi_missing_steam_imports");
const startTianyiCloudSaveUpload = callable<[], ApiResponse<CloudSaveUploadStartData>>("start_tianyi_cloud_save_upload");
const getTianyiCloudSaveUploadStatus = callable<[], ApiResponse<CloudSaveUploadStatusData>>(
  "get_tianyi_cloud_save_upload_status",
);
const listTianyiCloudSaveRestoreOptions = callable<[], ApiResponse<CloudSaveRestoreOptionsData>>(
  "list_tianyi_cloud_save_restore_options",
);
const listTianyiCloudSaveRestoreEntries = callable<
  [{ game_id: string; game_key: string; game_title: string; version_name: string }],
  ApiResponse<CloudSaveRestoreEntriesData>
>("list_tianyi_cloud_save_restore_entries");
const planTianyiCloudSaveRestore = callable<
  [{ game_id: string; game_key: string; game_title: string; version_name: string; selected_entry_ids: string[]; target_dir?: string }],
  ApiResponse<CloudSaveRestorePlanData>
>("plan_tianyi_cloud_save_restore");
const applyTianyiCloudSaveRestore = callable<
  [{ plan_id: string; confirm_overwrite: boolean }],
  ApiResponse<CloudSaveRestoreApplyData>
>("apply_tianyi_cloud_save_restore");
const getTianyiCloudSaveRestoreStatus = callable<[], ApiResponse<CloudSaveRestoreStatusData>>(
  "get_tianyi_cloud_save_restore_status",
);
const listTianyiLocalSaveImportCandidates = callable<[], ApiResponse<LocalSaveImportCandidatesData>>(
  "list_tianyi_local_save_import_candidates",
);
const backupTianyiLocalSaveToInstall = callable<
  [{ game_id: string; game_key: string; game_title: string }],
  ApiResponse<LocalSaveBackupApplyData>
>("backup_tianyi_local_save_to_install");
const planTianyiLocalSaveImport = callable<
  [{ game_id: string; game_key: string; game_title: string; source_path: string; target_dir?: string }],
  ApiResponse<LocalSaveImportPlanData>
>("plan_tianyi_local_save_import");
const applyTianyiLocalSaveImport = callable<
  [{ plan_id: string; confirm_overwrite: boolean }],
  ApiResponse<LocalSaveImportApplyData>
>("apply_tianyi_local_save_import");
const listTianyiRuntimeRepairCandidates = callable<[], ApiResponse<RuntimeRepairCandidatesData>>(
  "list_tianyi_runtime_repair_candidates",
);
const listTianyiRuntimeRepairPackages = callable<[], ApiResponse<RuntimeRepairPackagesData>>(
  "list_tianyi_runtime_repair_packages",
);
const startTianyiRuntimeRepair = callable<
  [{ game_ids: string[]; package_ids: string[] }],
  ApiResponse<RuntimeRepairStartData>
>("start_tianyi_runtime_repair");
const getTianyiRuntimeRepairStatus = callable<[], ApiResponse<RuntimeRepairStatusData>>(
  "get_tianyi_runtime_repair_status",
);
const downloadSwitchEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_switch_emulator",
);
const getSwitchEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_switch_emulator_status");
const downloadPs1Emulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_ps1_emulator",
);
const getPs1EmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_ps1_emulator_status");
const downloadPs2Emulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_ps2_emulator",
);
const getPs2EmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_ps2_emulator_status");
const downloadPs3Emulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_ps3_emulator",
);
const getPs3EmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_ps3_emulator_status");
const downloadPspEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_psp_emulator",
);
const getPspEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_psp_emulator_status");
const downloadFcEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_fc_emulator",
);
const getFcEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_fc_emulator_status");
const downloadMdEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_md_emulator",
);
const getMdEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_md_emulator_status");
const downloadArcadeEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_arcade_emulator",
);
const getArcadeEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_arcade_emulator_status");
const listInstalledEmulatorRepairCandidates = callable<[], ApiResponse<InstalledEmulatorRepairCandidatesData>>(
  "list_installed_emulator_repair_candidates",
);
const repairInstalledEmulator = callable<
  [{ emulator_id: string }],
  ApiResponse<InstalledEmulatorRepairResultData>
>("repair_installed_emulator");
const downloadGbaEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_gba_emulator",
);
const getGbaEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_gba_emulator_status");
const download3dsEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_3ds_emulator",
);
const get3dsEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_3ds_emulator_status");
const downloadNdsEmulator = callable<[Record<string, unknown>?], ApiResponse<Record<string, unknown>>>(
  "download_nds_emulator",
);
const getNdsEmulatorStatus = callable<[], ApiResponse<SwitchEmulatorStatusData>>("get_nds_emulator_status");
const checkPluginReleaseUpdate = callable<[], ApiResponse<PluginReleaseCheckData>>("check_plugin_release_update");
const startPluginReleaseDownload = callable<
  [PluginReleaseDownloadPayload?],
  ApiResponse<PluginReleaseDownloadStartData>
>("start_plugin_release_download");
const getPluginReleaseDownloadStatus = callable<[], ApiResponse<PluginReleaseDownloadStatusData>>(
  "get_plugin_release_download_status",
);
const recordTianyiGameAction = callable<
  [{ phase: string; app_id: string; action_name?: string }],
  ApiResponse<Record<string, unknown>>
>("record_tianyi_game_action");
const getTianyiLibraryGameTimeStats = callable<
  [{ app_id: string; title?: string }],
  ApiResponse<LibraryGameTimeStatsData>
>("get_tianyi_library_game_time_stats");
const uninstallTianyiInstalledGame = callable<[UninstallInstalledPayload], ApiResponse<Record<string, unknown>>>(
  "uninstall_tianyi_installed_game",
);

let freedeckBackendReloadPromise: Promise<void> | null = null;

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return String(error.message || error);
  }
  return String(error ?? "");
}

function isMissingResourceReactionCallableError(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();
  if (!message.includes("has no attribute")) return false;
  return (
    message.includes("get_tianyi_resource_pool_reaction_state") ||
    message.includes("toggle_tianyi_resource_pool_reaction")
  );
}

function isMissingResourcePoolSubmitCallableError(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();
  if (!message.includes("has no attribute")) return false;
  return message.includes("submit_tianyi_resource_pool_entry");
}

function getResourceReactionBackendMismatchMessage(): string {
  return "检测到 Freedeck 后端还是旧实例，已尝试自动重载；如果仍失败，请在 Decky 里手动重载 Freedeck 插件后再试。";
}

async function maybeReloadFreedeckBackendForReactionCall(error: unknown): Promise<boolean> {
  if (!isMissingResourceReactionCallableError(error)) return false;
  if (!freedeckBackendReloadPromise) {
    freedeckBackendReloadPromise = (async () => {
      await reloadPluginBackend(STORE_PLUGIN_NAME);
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1200);
      });
    })().finally(() => {
      freedeckBackendReloadPromise = null;
    });
  }
  await freedeckBackendReloadPromise;
  return true;
}

const PANEL_REQUEST_TIMEOUT_MS = 6000;
const PANEL_POLL_MODE_ACTIVE = "active";
const PANEL_POLL_MODE_IDLE = "idle";
const PANEL_POLL_MODE_BACKGROUND = "background";
type PanelPollMode = typeof PANEL_POLL_MODE_ACTIVE | typeof PANEL_POLL_MODE_IDLE | typeof PANEL_POLL_MODE_BACKGROUND;
const PANEL_ACTIVE_POLL_MS = 900;
const PANEL_IDLE_POLL_MS = 6000;
const PANEL_BACKGROUND_POLL_MS = 30000;
const PANEL_ACTIVE_GRACE_MS = 15000;
const FAILED_TASK_AUTO_DISMISS_SECONDS = 6;
const CATALOG_UPDATE_REQUEST_TIMEOUT_MS = 180000;
const STEAM_RESTART_FAILURE_COOLDOWN_MS = 10 * 60 * 1000;
const STEAM_RESTART_PROMPT_SHOW_COOLDOWN_MS = 20 * 1000;
const STEAM_RESTART_PROMPT_DISMISS_COOLDOWN_MS = 10 * 60 * 1000;
const CATALOG_COVER_FAILURE_COOLDOWN_MS = 20 * 1000;
const RESTART_PROMPT_HANDLED_STORAGE_KEY = "freedeck.restart_prompt_handled_ids.v1";
const RESTART_PROMPT_TASK_SEED_STORAGE_KEY = "freedeck.restart_prompt_task_seeded.v1";
const RESTART_PROMPT_HANDLED_MAX_ENTRIES = 160;

type RestartSteamPromptEntry = {
  id: string;
  message: string;
};

let restartSteamPromptOpen = false;
let restartSteamPromptTimer: number | null = null;
const restartSteamPromptQueue: RestartSteamPromptEntry[] = [];
const restartSteamPromptQueued = new Set<string>();
let restartSteamPromptFailureUntilCache = 0;
const restartSteamPromptSuppressedUntilCache = new Map<string, number>();
let restartSteamInFlight = false;
let restartPromptHandledPersistentLoaded = false;
const restartPromptHandledPersistentIds = new Set<string>();

function loadRestartPromptHandledPersistentIds(): Set<string> {
  if (restartPromptHandledPersistentLoaded) return restartPromptHandledPersistentIds;
  restartPromptHandledPersistentLoaded = true;
  try {
    const raw = window.localStorage?.getItem(RESTART_PROMPT_HANDLED_STORAGE_KEY) || "";
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const id = String(item || "").trim();
        if (id) restartPromptHandledPersistentIds.add(id);
      }
    }
  } catch {
    // ignore
  }
  return restartPromptHandledPersistentIds;
}

function saveRestartPromptHandledPersistentIds(): void {
  try {
    const values = Array.from(loadRestartPromptHandledPersistentIds());
    window.localStorage?.setItem(RESTART_PROMPT_HANDLED_STORAGE_KEY, JSON.stringify(values));
  } catch {
    // ignore
  }
}

function hasRestartPromptBeenHandled(id: string): boolean {
  const normalized = String(id || "").trim();
  if (!normalized) return false;
  return loadRestartPromptHandledPersistentIds().has(normalized);
}

function markRestartPromptHandled(id: string): void {
  const normalized = String(id || "").trim();
  if (!normalized) return;
  const ids = loadRestartPromptHandledPersistentIds();
  if (ids.has(normalized)) {
    ids.delete(normalized);
  }
  ids.add(normalized);
  while (ids.size > RESTART_PROMPT_HANDLED_MAX_ENTRIES) {
    const oldest = ids.values().next().value;
    if (!oldest) break;
    ids.delete(oldest);
  }
  saveRestartPromptHandledPersistentIds();
}

function isRestartPromptTaskHistorySeeded(): boolean {
  try {
    return window.localStorage?.getItem(RESTART_PROMPT_TASK_SEED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function setRestartPromptTaskHistorySeeded(): void {
  try {
    window.localStorage?.setItem(RESTART_PROMPT_TASK_SEED_STORAGE_KEY, "1");
  } catch {
    // ignore
  }
}

function getRestartPromptFailureUntil(): number {
  const until = Number(restartSteamPromptFailureUntilCache || 0);
  return Number.isFinite(until) && until > Date.now() ? until : 0;
}

function setRestartPromptFailureUntil(until: number): void {
  const normalized = Number.isFinite(until) ? Math.max(0, Math.floor(until)) : 0;
  restartSteamPromptFailureUntilCache = normalized;
}

function getRestartPromptSuppressedUntil(id: string): number {
  const normalized = String(id || "").trim();
  if (!normalized) return 0;
  const until = Math.max(0, Number(restartSteamPromptSuppressedUntilCache.get(normalized) || 0));
  if (!Number.isFinite(until) || until <= Date.now()) {
    if (restartSteamPromptSuppressedUntilCache.has(normalized)) {
      restartSteamPromptSuppressedUntilCache.delete(normalized);
    }
    return 0;
  }
  return until;
}

function suppressRestartPrompt(id: string, ttlMs: number): void {
  const normalized = String(id || "").trim();
  const normalizedTtl = Math.max(0, Number(ttlMs || 0));
  if (!normalized || normalizedTtl <= 0) return;
  restartSteamPromptSuppressedUntilCache.set(normalized, Date.now() + normalizedTtl);
}

function clearRestartSteamPromptQueue(): void {
  restartSteamPromptQueue.length = 0;
  restartSteamPromptQueued.clear();
}

function tryRestartSteamViaClient(): boolean {
  try {
    const host = window as unknown as {
      SteamClient?: { User?: { StartRestart?: (forceShutdown: boolean) => void } };
      top?: unknown;
      parent?: unknown;
    };
    const direct = host.SteamClient;
    const top = host.top as { SteamClient?: { User?: { StartRestart?: (forceShutdown: boolean) => void } } } | null;
    const parent = host.parent as { SteamClient?: { User?: { StartRestart?: (forceShutdown: boolean) => void } } } | null;
    for (const candidate of [direct, top?.SteamClient, parent?.SteamClient]) {
      const restart = candidate?.User?.StartRestart;
      if (typeof restart === "function") {
        restart(false);
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function scheduleRestartSteamPrompt(delayMs = 120): void {
  if (restartSteamPromptTimer !== null) return;
  restartSteamPromptTimer = window.setTimeout(() => {
    restartSteamPromptTimer = null;
    flushRestartSteamPromptQueue();
  }, Math.max(0, Number(delayMs || 0)));
}

function flushRestartSteamPromptQueue(): void {
  if (restartSteamPromptOpen) return;
  if (restartSteamInFlight) return;
  if (getRestartPromptFailureUntil() > Date.now()) return;
  const entry = restartSteamPromptQueue.shift();
  if (!entry) return;
  restartSteamPromptQueued.delete(entry.id);
  if (getRestartPromptSuppressedUntil(entry.id) > Date.now()) {
    scheduleRestartSteamPrompt(400);
    return;
  }
  restartSteamPromptOpen = true;
  suppressRestartPrompt(entry.id, STEAM_RESTART_PROMPT_SHOW_COOLDOWN_MS);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    restartSteamPromptOpen = false;
    scheduleRestartSteamPrompt(240);
  };

  try {
    showModal(
      <ConfirmModal
        strTitle="重启 Steam"
        strDescription={`${entry.message}\n\n是否现在重启 Steam（不会重启系统）？`}
        strOKButtonText="现在重启"
        strCancelButtonText="稍后"
        onOK={() => {
          release();
          if (tryRestartSteamViaClient()) {
            setRestartPromptFailureUntil(0);
            toaster.toast({ title: "DeckyStore", body: "已请求重启 Steam" });
            return;
          }
          restartSteamInFlight = true;
          suppressRestartPrompt(entry.id, STEAM_RESTART_FAILURE_COOLDOWN_MS);
          toaster.toast({ title: "DeckyStore", body: "正在重启 Steam..." });
          void (async () => {
            try {
              const result = await restartSteam();
              if (result.status !== "success" || result.data?.ok === false) {
                throw new Error(String(result.message || result.data?.message || "重启 Steam 失败"));
              }
              setRestartPromptFailureUntil(0);
              toaster.toast({ title: "DeckyStore", body: "已请求重启 Steam" });
            } catch (error) {
              setRestartPromptFailureUntil(Date.now() + STEAM_RESTART_FAILURE_COOLDOWN_MS);
              suppressRestartPrompt(entry.id, STEAM_RESTART_FAILURE_COOLDOWN_MS);
              clearRestartSteamPromptQueue();
              toaster.toast({ title: "DeckyStore", body: `重启 Steam 失败：${error}` });
            } finally {
              restartSteamInFlight = false;
            }
          })();
        }}
        onCancel={() => {
          suppressRestartPrompt(entry.id, STEAM_RESTART_PROMPT_DISMISS_COOLDOWN_MS);
          release();
        }}
      />,
      undefined,
      {
        strTitle: "重启 Steam",
        bNeverPopOut: true,
        fnOnClose: () => {
          release();
        },
      },
    );
    markRestartPromptHandled(entry.id);
  } catch {
    release();
    if (!restartSteamPromptQueued.has(entry.id)) {
      restartSteamPromptQueued.add(entry.id);
      restartSteamPromptQueue.unshift(entry);
    }
    scheduleRestartSteamPrompt(600);
  }
}

function showRestartSteamPrompt(
  input:
    | string
    | {
    id?: string;
    message?: string;
  },
): boolean {
  const message =
    typeof input === "string"
      ? String(input || "").trim()
      : String(input?.message || "").trim();
  const normalizedMessage = message || "Steam 库变更可能需要重启 Steam 才能生效。";
  const id =
    typeof input === "string"
      ? normalizedMessage
      : String(input?.id || "").trim() || normalizedMessage;
  if (!id) return false;
  if (restartSteamInFlight) return false;
  if (getRestartPromptFailureUntil() > Date.now()) return false;
  if (hasRestartPromptBeenHandled(id)) return false;
  if (getRestartPromptSuppressedUntil(id) > Date.now()) return false;
  if (restartSteamPromptQueued.has(id)) return false;
  restartSteamPromptQueued.add(id);
  restartSteamPromptQueue.push({
    id,
    message: normalizedMessage,
  });
  scheduleRestartSteamPrompt(0);
  return true;
}

const EMPTY_SETTINGS: SettingsState = {
  download_dir: "",
  install_dir: "",
  emulator_dir: "",
  alist_base_url: "",
  alist_token: "",
  alist_remote_path: "",
  split_count: 16,
  aria2_fast_mode: false,
  force_ipv4: true,
  auto_switch_line: true,
  page_size: 50,
  auto_delete_package: false,
  auto_install: true,
  lsfg_enabled: false,
  emulator_crt_enabled: true,
  show_playtime_widget: true,
  show_freedeck_library_entry: true,
  cloud_save_auto_upload: false,
  cloud_save_prefer_baidu_openapi: false,
  screen_off_download_auto_suspend: false,
};

const EMPTY_SCREEN_OFF_DOWNLOAD_STATE: ScreenOffDownloadState = {
  enabled: false,
  auto_suspend_after_complete: false,
  inhibit_active: false,
  active_tasks: 0,
  current_task_id: "",
  current_title: "",
  current_stage_text: "等待下载开始",
  current_progress: 0,
  current_speed: 0,
  had_active_tasks: false,
  download_completed: false,
  message: "未开启",
  last_error: "",
  updated_at: 0,
};
const LOCAL_API_ORIGIN_FALLBACK = "http://127.0.0.1:20064";

const EMPTY_SWITCH_EMULATOR_STATUS: SwitchEmulatorStatusData & { loaded: boolean } = {
  installed: false,
  exe_path: "",
  message: "",
  loaded: false,
};

const EMPTY_CLOUD_SAVE_STATE: CloudSaveUploadState = {
  provider: "",
  stage: "idle",
  message: "未开始",
  reason: "",
  running: false,
  progress: 0,
  current_game: "",
  total_games: 0,
  processed_games: 0,
  uploaded: 0,
  skipped: 0,
  failed: 0,
  results: [],
  last_result: {
    provider: "",
    stage: "",
    reason: "",
    message: "",
    started_at: 0,
    finished_at: 0,
    timestamp: "",
    total_games: 0,
    processed_games: 0,
    uploaded: 0,
    skipped: 0,
    failed: 0,
    results: [],
  },
};

const EMPTY_CLOUD_SAVE_RESTORE_STATE: CloudSaveRestoreState = {
  stage: "idle",
  message: "未开始",
  reason: "",
  running: false,
  progress: 0,
  target_game_id: "",
  target_game_title: "",
  target_game_key: "",
  target_version: "",
  selected_entry_ids: [],
  selected_target_dir: "",
  requires_confirmation: false,
  conflict_count: 0,
  conflict_samples: [],
  restored_files: 0,
  restored_entries: 0,
  results: [],
  last_result: {
    status: "",
    reason: "",
    message: "",
    target_dir: "",
    restored_files: 0,
    restored_entries: 0,
    conflicts_overwritten: 0,
    results: [],
  },
};

const EMPTY_RUNTIME_REPAIR_STATE: RuntimeRepairState = {
  stage: "idle",
  message: "未开始",
  reason: "",
  running: false,
  progress: 0,
  total_games: 0,
  processed_games: 0,
  total_steps: 0,
  completed_steps: 0,
  succeeded_steps: 0,
  skipped_steps: 0,
  failed_steps: 0,
  current_game_id: "",
  current_game_title: "",
  current_package_id: "",
  current_package_label: "",
  results: [],
  last_result: {
    stage: "",
    reason: "",
    message: "",
    started_at: 0,
    finished_at: 0,
    duration_seconds: 0,
    total_games: 0,
    processed_games: 0,
    total_steps: 0,
    completed_steps: 0,
    succeeded_steps: 0,
    skipped_steps: 0,
    failed_steps: 0,
    results: [],
  },
};

const EMPTY_PLUGIN_RELEASE_STATE: PluginReleaseDownloadState = {
  stage: "idle",
  message: "未检查",
  reason: "",
  running: false,
  progress: 0,
  current_version: "",
  latest_version: "",
  release_name: "",
  published_at: "",
  asset_name: "",
  has_update: false,
  target_path: "",
  download_url: "",
  html_url: "",
  downloaded_bytes: 0,
  total_bytes: 0,
};

const PAGE_SIZE_OPTIONS = [20, 30, 50, 80, 100, 150, 200].map((value) => ({
  data: value,
  label: `${value} / 页`,
}));

const EMPTY_PLAY_HISTORY_SHOWCASE: PlayHistoryShowcaseData = {
  total: 0,
  played_total: 0,
  active_total: 0,
  total_playtime_seconds: 0,
  total_playtime_text: "0 分钟",
  generated_at: 0,
  items: [],
};

const EMPTY_PLAY_HISTORY_SHOWCASE_MEDIA: PlayHistoryShowcaseMediaData = {
  game_id: "",
  title: "",
  categories: "",
  app_id: 0,
  cover_url: "",
  square_cover_url: "",
  hero_url: "",
  screenshots: [],
  source: "",
  matched_title: "",
};

const EMPTY_STATE: PanelState = {
  login: { logged_in: false, user_account: "", message: "" },
  quark_login: { logged_in: false, user_account: "", message: "" },
  baidu_login: { logged_in: false, user_account: "", message: "" },
  baidu_openapi_login: { configured: false, logged_in: false, user_account: "", message: "" },
  baidu_alist_auth_login: { configured: false, logged_in: false, user_account: "", message: "" },
  ctfile_login: { configured: false, token_hint: "", message: "" },
  installed: { total: 0, preview: [] },
  tasks: [],
  settings: EMPTY_SETTINGS,
  library_url: "",
  screen_off_download: EMPTY_SCREEN_OFF_DOWNLOAD_STATE,
};

const GLOBAL_SCREEN_OFF_OVERLAY_ID = "FreedeckScreenOffDownloadOverlay";
type ScreenOffOverlayListener = () => void;
let globalScreenOffDownloadState: ScreenOffDownloadState = EMPTY_SCREEN_OFF_DOWNLOAD_STATE;
const globalScreenOffDownloadListeners = new Set<ScreenOffOverlayListener>();

function emitGlobalScreenOffDownloadState(): void {
  for (const listener of Array.from(globalScreenOffDownloadListeners)) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

function setGlobalScreenOffDownloadState(nextState: Partial<ScreenOffDownloadState> | null | undefined): void {
  globalScreenOffDownloadState = normalizeScreenOffDownloadState({
    ...globalScreenOffDownloadState,
    ...(nextState || {}),
  });
  emitGlobalScreenOffDownloadState();
}

function getGlobalScreenOffDownloadState(): ScreenOffDownloadState {
  return normalizeScreenOffDownloadState(globalScreenOffDownloadState);
}

function subscribeGlobalScreenOffDownloadState(listener: ScreenOffOverlayListener): () => void {
  globalScreenOffDownloadListeners.add(listener);
  return () => {
    globalScreenOffDownloadListeners.delete(listener);
  };
}

interface GamepadTabClassMap {
  GamepadTabbedPage?: string;
  TabsRowScroll?: string;
  TabRowTabs?: string;
  TabHeaderRowWrapper?: string;
  TabRow?: string;
  Tab?: string;
  TabTitle?: string;
  TabContents?: string;
  TabContentsScroll?: string;
  Left?: string;
  Right?: string;
  Glyphs?: string;
  Arrows?: string;
  Active?: string;
  Selected?: string;
}

function getGamepadTabClassMap(): GamepadTabClassMap | null {
  const map = (DeckyUiNS as unknown as { gamepadTabbedPageClasses?: GamepadTabClassMap }).gamepadTabbedPageClasses;
  if (!map || typeof map !== "object") return null;
  return map;
}

function resetDeckyTabRowScroll(container: ParentNode | null | undefined): void {
  const classMap = getGamepadTabClassMap();
  if (!classMap || !container) return;
  const rowClass = classMap.TabsRowScroll || classMap.TabRowTabs;
  if (!rowClass) return;
  const row = container.querySelector(`.${rowClass}`) as HTMLElement | null;
  if (!row) return;
  row.style.scrollBehavior = "auto";
  row.scrollLeft = 0;
}

function focusDeckyTabRow(
  container: ParentNode | null | undefined,
  tabs: ReadonlyArray<{ id: string; title: string }>,
  tabId?: string,
): void {
  const classMap = getGamepadTabClassMap();
  if (!classMap || !container) return;
  const tabClass = classMap.Tab;
  if (!tabClass) return;

  let target: HTMLElement | null = null;
  if (tabId) {
    const tabTitle = tabs.find((tab) => tab.id === tabId)?.title;
    if (tabTitle) {
      const matches = container.querySelectorAll(`.${tabClass}`);
      for (const match of Array.from(matches)) {
        const element = match as HTMLElement;
        if (element.textContent?.trim() === tabTitle) {
          target = element;
          break;
        }
      }
    }
  }

  if (!target) {
    const activeClass = classMap.Active || classMap.Selected;
    const selector = activeClass ? `.${tabClass}.${activeClass}` : `.${tabClass}`;
    target = container.querySelector(selector) as HTMLElement | null;
  }

  target?.focus?.();
}

let cachedNativeLibraryFocusClassName: string | null = null;
const NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS = "freedeck-library-grid-card-focus-state";

function getNativeLibraryFocusClassName(): string {
  if (cachedNativeLibraryFocusClassName !== null) return cachedNativeLibraryFocusClassName;
  const libraryClasses = (DeckyUiNS as unknown as { gamepadLibraryClasses?: Record<string, string> }).gamepadLibraryClasses;
  const backgroundClass =
    String(
      libraryClasses?.["ItemFocusAnim-darkGrey"] ||
        libraryClasses?.["ItemFocusAnim-darkerGrey"] ||
        resolveStaticClassByKey("ItemFocusAnim-darkGrey") ||
        resolveStaticClassByKey("ItemFocusAnim-darkerGrey") ||
        "",
    ).trim();
  const borderClass = String(
    libraryClasses?.["ItemFocusAnimBorder-darkGrey"] || resolveStaticClassByKey("ItemFocusAnimBorder-darkGrey") || "",
  ).trim();
  const animationClass = String(libraryClasses?.focusAnimation || resolveStaticClassByKey("focusAnimation") || "").trim();
  cachedNativeLibraryFocusClassName = [
    NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS,
    backgroundClass,
    borderClass,
    animationClass,
  ]
    .filter(Boolean)
    .join(" ");
  return cachedNativeLibraryFocusClassName;
}

function focusNavigableElement(node: HTMLElement | null | undefined): void {
  window.requestAnimationFrame(() => {
    const root = node || null;
    if (!root) return;
    const target =
      (typeof root.focus === "function" && root.tabIndex >= 0
        ? root
        : (root.querySelector(
            'button, [role="button"], [tabindex]:not([tabindex="-1"]), a[href], input, textarea, select',
          ) as HTMLElement | null)) || root;
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    target.focus?.();
  });
}

function handleHorizontalGamepadRowNavigation(
  button: number,
  refs: Array<HTMLElement | null | undefined>,
  index: number,
  swallowVertical = true,
): boolean {
  const safeIndex = Math.max(0, Math.min(index, refs.length - 1));
  if (button === GamepadButton.DIR_LEFT) {
    focusNavigableElement(refs[Math.max(0, safeIndex - 1)] || null);
    return true;
  }
  if (button === GamepadButton.DIR_RIGHT) {
    focusNavigableElement(refs[Math.min(refs.length - 1, safeIndex + 1)] || null);
    return true;
  }
  if (swallowVertical && (button === GamepadButton.DIR_UP || button === GamepadButton.DIR_DOWN)) {
    return true;
  }
  return false;
}

function resolveDirectionalGridTargetIndex(
  button: number,
  refs: Array<HTMLElement | null | undefined>,
  currentIndex: number,
): number {
  const current = refs[currentIndex] || null;
  if (!current) return -1;
  const currentRect = current.getBoundingClientRect();
  const currentCenterX = currentRect.left + currentRect.width / 2;
  const currentCenterY = currentRect.top + currentRect.height / 2;
  const horizontal = button === GamepadButton.DIR_LEFT || button === GamepadButton.DIR_RIGHT;
  const vertical = button === GamepadButton.DIR_UP || button === GamepadButton.DIR_DOWN;
  if (!horizontal && !vertical) return -1;

  let bestIndex = -1;
  let bestScore = Number.POSITIVE_INFINITY;

  refs.forEach((node, index) => {
    if (!node || index === currentIndex) return;
    const rect = node.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const deltaX = centerX - currentCenterX;
    const deltaY = centerY - currentCenterY;

    if (button === GamepadButton.DIR_LEFT && deltaX >= -4) return;
    if (button === GamepadButton.DIR_RIGHT && deltaX <= 4) return;
    if (button === GamepadButton.DIR_UP && deltaY >= -4) return;
    if (button === GamepadButton.DIR_DOWN && deltaY <= 4) return;

    const primaryDistance = horizontal ? Math.abs(deltaX) : Math.abs(deltaY);
    const secondaryDistance = horizontal ? Math.abs(deltaY) : Math.abs(deltaX);
    const alignmentThreshold = horizontal ? Math.max(24, currentRect.height * 0.7) : Math.max(24, currentRect.width * 0.7);
    const alignmentPenalty = secondaryDistance > alignmentThreshold ? 1_000_000 : 0;
    const score = alignmentPenalty + primaryDistance * 1000 + secondaryDistance;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  return bestIndex;
}

function HorizontalNavButton(props: {
  label: string;
  disabled?: boolean;
  onClick?: (() => void) | null;
  onDirection?: ((button: number) => boolean) | null;
  buttonRef?: ((node: HTMLDivElement | null) => void) | null;
  flex?: string;
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  minHeight?: string;
  compact?: boolean;
}) {
  return (
    <div
      className="freedeck-install-action-focusable"
      ref={props.buttonRef || undefined}
      style={{
        flex: props.flex || "1 1 0",
        width: props.width,
        minWidth: props.minWidth || "0",
        maxWidth: props.maxWidth,
        display: "block",
      }}
    >
      <div className={`freedeck-install-action-button-shell${props.disabled ? " is-disabled" : ""}${props.compact ? " is-compact" : ""}`}>
        <DialogButton
          className="freedeck-install-action-dialog-button"
          disabled={props.disabled}
          onClick={() => {
            if (props.disabled) return;
            props.onClick?.();
          }}
          onOKButton={() => {
            if (props.disabled) return;
            props.onClick?.();
          }}
          {...({
            onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
              const handled = props.onDirection?.(Number(event?.detail?.button || 0));
              if (!handled) return;
              event?.preventDefault?.();
              event?.stopPropagation?.();
            },
          } as Record<string, unknown>)}
          style={{
            width: "100%",
            minWidth: "100%",
            maxWidth: "100%",
            minHeight: props.minHeight || "46px",
            padding: props.compact ? "0" : undefined,
            justifyContent: "center",
          }}
        >
          {props.label}
        </DialogButton>
      </div>
    </div>
  );
}

function formatSpeed(speed: number): string {
  let value = Number(speed || 0);
  if (!Number.isFinite(value) || value <= 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function formatPlaytimeText(seconds: number, fallback?: string): string {
  const fallbackText = String(fallback || "").trim();
  if (fallbackText) return fallbackText;
  const totalSeconds = Math.max(0, Number(seconds || 0));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  if (minutes > 0) return `${minutes} 分钟`;
  return "0 分钟";
}

function formatLastPlayedText(lastPlayedAt: number | undefined): string {
  const timestamp = Math.max(0, Number(lastPlayedAt || 0));
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "未记录";
  const date = new Date(timestamp * 1000);
  if (Number.isNaN(date.getTime())) return "未记录";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function formatRelativeElapsedText(timestampSeconds: number | undefined): string {
  const timestamp = Math.max(0, Number(timestampSeconds || 0));
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "暂无成功同步";
  const now = Math.floor(Date.now() / 1000);
  const delta = Math.max(0, now - timestamp);
  if (delta < 60) return "1 分钟内";
  if (delta < 3600) return `${Math.max(1, Math.floor(delta / 60))} 分钟前`;
  if (delta < 86400) return `${Math.max(1, Math.floor(delta / 3600))} 小时前`;
  if (delta < 86400 * 30) return `${Math.max(1, Math.floor(delta / 86400))} 天前`;
  if (delta < 86400 * 365) return `${Math.max(1, Math.floor(delta / (86400 * 30)))} 个月前`;
  return `${Math.max(1, Math.floor(delta / (86400 * 365)))} 年前`;
}

function formatInstalledStatusText(status: string | undefined): string {
  const normalized = String(status || "").trim().toLowerCase();
  if (!normalized) return "未知状态";
  if (normalized === "installed") return "已安装";
  if (normalized === "installing") return "安装中";
  if (normalized === "failed") return "安装失败";
  if (normalized === "canceled") return "已取消";
  if (normalized === "skipped") return "已跳过";
  return String(status || "");
}

function hasPlayedMetrics(item: InstalledGameItem | undefined | null): boolean {
  if (!item) return false;
  return (
    Boolean(item.playtime_active) ||
    Math.max(0, Number(item.playtime_seconds || 0)) > 0 ||
    Math.max(0, Number(item.playtime_sessions || 0)) > 0 ||
    Math.max(0, Number(item.playtime_last_played_at || 0)) > 0
  );
}

function compareNumbersDesc(left: number | undefined, right: number | undefined): number {
  return Math.max(0, Number(right || 0)) - Math.max(0, Number(left || 0));
}

function showcaseCatalogLikeItem(item: InstalledGameItem | null | undefined): Partial<CatalogItem> {
  return {
    game_id: String(item?.game_id || ""),
    title: String(item?.title || ""),
    platform: String(item?.platform || ""),
    categories: String(item?.categories || item?.platform || ""),
    app_id: Math.max(0, Number(item?.steam_app_id || 0)),
    cover_url: String(item?.cover_url || ""),
    square_cover_url: String(item?.square_cover_url || ""),
    proxy_cover_url: String(item?.proxy_cover_url || ""),
    proxy_square_cover_url: String(item?.proxy_square_cover_url || ""),
    remote_cover_url: String(item?.remote_cover_url || ""),
    remote_square_cover_url: String(item?.remote_square_cover_url || ""),
    display_cover_url: String(item?.display_cover_url || ""),
    preview_cover_url: String(item?.preview_cover_url || ""),
    cover_candidates: Array.isArray(item?.cover_candidates)
      ? item.cover_candidates.map((candidate) => String(candidate || "").trim()).filter(Boolean)
      : [],
  };
}

function showcaseInstalledItemKey(item: InstalledGameItem | null | undefined): string {
  const gameId = String(item?.game_id || "").trim();
  const installPath = String(item?.install_path || "").trim();
  const steamAppId = Math.max(0, Number(item?.steam_app_id || 0));
  const title = String(item?.title || "").trim();
  return [gameId || title || String(steamAppId || ""), installPath || String(steamAppId || "")]
    .filter(Boolean)
    .join("::");
}

function buildShowcaseRowCover(
  item: InstalledGameItem | null | undefined,
  cover: CatalogCoverData | null | undefined,
  proxyBaseUrl = "",
): string {
  const pseudoItem = showcaseCatalogLikeItem(item);
  return (
    String(cover?.square_cover_url || "").trim() ||
    String(cover?.cover_url || "").trim() ||
    buildReliableCatalogPreviewCover(pseudoItem, cover, buildLibraryPlaceholderCover(pseudoItem, "library"), proxyBaseUrl)
  );
}

const HomePreviewCoverImage = memo(function HomePreviewCoverImage(props: {
  item: InstalledGameItem;
  cover: CatalogCoverData | null | undefined;
  proxyBaseUrl?: string;
}) {
  const pseudoItem = useMemo(() => showcaseCatalogLikeItem(props.item), [props.item]);
  const fallbackCover = useMemo(() => buildLibraryPlaceholderCover(pseudoItem, "library"), [pseudoItem]);
  const coverCandidates = useMemo(() => {
    const candidates = [
      buildShowcaseRowCover(props.item, props.cover, props.proxyBaseUrl || ""),
      ...buildPreferredCoverCandidates(pseudoItem, props.cover, props.proxyBaseUrl || ""),
      fallbackCover,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    return Array.from(new Set(candidates));
  }, [fallbackCover, props.cover, props.item, props.proxyBaseUrl, pseudoItem]);
  const [coverIndex, setCoverIndex] = useState<number>(0);
  const resolvedCover =
    String(coverCandidates[Math.max(0, Math.min(coverIndex, Math.max(coverCandidates.length - 1, 0)))] || "").trim() || fallbackCover;

  useEffect(() => {
    setCoverIndex(0);
  }, [coverCandidates, fallbackCover]);

  const placeholderBackground = useMemo(() => {
    const candidate = String(fallbackCover || "").trim();
    if (!candidate) return "none";
    return `url(${JSON.stringify(candidate)})`;
  }, [fallbackCover]);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        backgroundImage: placeholderBackground,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <img
        src={resolvedCover}
        alt={String(props.item.title || "封面")}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => {
          setCoverIndex((current) => {
            const next = current + 1;
            return next < coverCandidates.length ? next : current;
          });
        }}
        style={{
          position: "absolute",
          inset: 0,
          display: "block",
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: resolvedCover ? 1 : 0,
          transition: "opacity 140ms ease",
        }}
      />
    </div>
  );
});

function clampProgress(progress: number): number {
  const value = Number(progress || 0);
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function resolveTaskDisplayProgress(task: TaskItem): number {
  const explicit = Number(task.display_progress);
  if (Number.isFinite(explicit)) return clampProgress(explicit);
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const installStatus = String(task.install_status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  const downloadProgress = clampProgress(Number(task.progress || 0));
  const installProgress = clampProgress(Number(task.install_progress || 0));
  if (downloadStatus !== "complete") return clampProgress(downloadProgress * 0.92);
  if (archiveState === "archive_detecting") return clampProgress(Math.max(92, 92 + installProgress * 0.02));
  if (archiveState === "archive_incomplete") return clampProgress(Math.max(92, 92 + installProgress * 0.02));
  if (archiveState === "archive_validating") return clampProgress(Math.max(93, 93 + installProgress * 0.03));
  if (archiveState === "extracting") return clampProgress(Math.max(95, 92 + installProgress * 0.08));
  if (archiveState === "completed") return 100;
  if (!installStatus || ["installed", "bundled", "skipped"].includes(installStatus)) return 100;
  return clampProgress(92 + installProgress * 0.08);
}

function downloadStatusText(status: string): string {
  const value = String(status || "").toLowerCase();
  if (value === "active") return "下载中";
  if (value === "waiting") return "等待中";
  if (value === "paused") return "已暂停";
  if (value === "complete") return "下载完成";
  if (value === "error") return "下载失败";
  if (value === "removed") return "已移除";
  return status || "未知";
}

function installStatusText(status: string): string {
  const value = String(status || "").toLowerCase();
  if (value === "pending") return "待处理";
  if (value === "installing") return "安装中";
  if (value === "installed") return "已安装";
  if (value === "bundled") return "分卷";
  if (value === "skipped") return "已跳过";
  if (value === "canceled") return "已取消";
  if (value === "failed") return "安装失败";
  return status || "未开始";
}

function archiveStateText(state: string): string {
  const value = String(state || "").trim().toLowerCase();
  if (value === "waiting") return "等待中";
  if (value === "downloading") return "下载中";
  if (value === "paused") return "已暂停";
  if (value === "download_failed") return "下载失败";
  if (value === "downloaded") return "下载完成";
  if (value === "archive_detecting") return "识别分卷中";
  if (value === "archive_incomplete") return "缺少分卷";
  if (value === "archive_validating") return "校验压缩包";
  if (value === "archive_validation_failed") return "校验失败";
  if (value === "extracting") return "解压中";
  if (value === "extract_failed") return "解压失败";
  if (value === "completed") return "已完成";
  return "";
}

const ARCHIVE_PIPELINE_ACTIVE_STATES = new Set([
  "archive_detecting",
  "archive_incomplete",
  "archive_validating",
  "extracting",
]);

const ARCHIVE_PIPELINE_FAILURE_STATES = new Set(["archive_validation_failed", "extract_failed"]);

const TASK_INSTALL_CLEARABLE_STATUSES = new Set(["failed", "canceled", "skipped", "bundled"]);

function isArchivePipelineActiveState(state: string): boolean {
  return ARCHIVE_PIPELINE_ACTIVE_STATES.has(String(state || "").trim().toLowerCase());
}

function isArchivePipelineFailureState(state: string): boolean {
  return ARCHIVE_PIPELINE_FAILURE_STATES.has(String(state || "").trim().toLowerCase());
}

function isTaskInstallReady(task: TaskItem): boolean {
  const installStatus = String(task.install_status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  return archiveState === "completed" || installStatus === "installed";
}

function isTaskInstallInFlight(task: TaskItem): boolean {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const installStatus = String(task.install_status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  if (isArchivePipelineActiveState(archiveState)) return true;
  if (installStatus === "installing") return true;
  if (downloadStatus === "complete" && installStatus && !TASK_INSTALL_CLEARABLE_STATUSES.has(installStatus) && installStatus !== "installed") {
    return true;
  }
  return false;
}

function isTaskPostDownloadPhase(task: TaskItem): boolean {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  if (downloadStatus === "complete") return true;
  if (archiveState === "completed") return true;
  if (isArchivePipelineActiveState(archiveState)) return true;
  if (isArchivePipelineFailureState(archiveState)) return true;
  return false;
}

function isTaskFailed(task: TaskItem): boolean {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const installStatus = String(task.install_status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  return downloadStatus === "error" || installStatus === "failed" || isArchivePipelineFailureState(archiveState);
}

function isTaskClearable(task: TaskItem): boolean {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const installStatus = String(task.install_status || "").trim().toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  if (downloadStatus === "error") return true;
  if (isArchivePipelineFailureState(archiveState)) return true;
  if (isTaskPostDownloadPhase(task) && TASK_INSTALL_CLEARABLE_STATUSES.has(installStatus)) return true;
  return false;
}

function isTaskAwaitingSteamImport(task: TaskItem): boolean {
  const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
  return isTaskInstallReady(task) && ["pending", "importing", "needs_exe"].includes(steamStatus);
}

function runtimeRepairStageText(stage: string): string {
  const value = String(stage || "").toLowerCase();
  if (value === "running") return "修复中";
  if (value === "completed") return "已完成";
  if (value === "failed") return "失败";
  return "未开始";
}

function pluginReleaseStageText(stage: string): string {
  const value = String(stage || "").toLowerCase();
  if (value === "checking") return "检查中";
  if (value === "ready") return "可下载";
  if (value === "downloading") return "下载中";
  if (value === "installing") return "覆盖中";
  if (value === "completed") return "已完成";
  if (value === "error") return "失败";
  return "未检查";
}

function runtimeRepairResultStatusText(status: string): string {
  const value = String(status || "").toLowerCase();
  if (value === "success") return "成功";
  if (value === "skipped") return "跳过";
  if (value === "failed") return "失败";
  return status || "未知";
}

function progressColors(task: TaskItem): { track: string; fill: string; label: string } {
  const downloadStatus = String(task.status || "").toLowerCase();
  const archiveState = String(task.archive_state || "").toLowerCase();
  if (isTaskFailed(task)) {
    return { track: "rgba(255, 87, 87, 0.2)", fill: "#ff5757", label: "#ffb2b2" };
  }
  if (archiveState === "archive_incomplete") {
    return { track: "rgba(255, 184, 64, 0.22)", fill: "#ffb840", label: "#ffe2a8" };
  }
  if (isTaskInstallReady(task)) {
    return { track: "rgba(67, 181, 129, 0.2)", fill: "#43b581", label: "#b8f3d7" };
  }
  if (downloadStatus === "paused") {
    return { track: "rgba(255, 184, 64, 0.22)", fill: "#ffb840", label: "#ffe2a8" };
  }
  return { track: "rgba(208, 188, 255, 0.24)", fill: "#d0bcff", label: "#ece2ff" };
}

function TaskProgressRow(
  task: TaskItem,
  options?: {
    pausing?: boolean;
    canceling?: boolean;
    busy?: boolean;
    selectingExe?: boolean;
    onPauseToggle?: (task: TaskItem) => void;
    onCancel?: (task: TaskItem) => void;
    onSelectExe?: (task: TaskItem) => void;
  },
) {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  const rawInstallStatus = String(task.install_status || "").trim();
  const installStatus = rawInstallStatus.toLowerCase();
  const archiveState = String(task.archive_state || "").trim().toLowerCase();
  const archiveErrorCode = String(task.archive_error_code || "").trim().toLowerCase();
  const archiveMissingParts = Array.isArray(task.archive_missing_parts) ? task.archive_missing_parts : [];
  const archiveLastFailureMessage = String(task.archive_last_failure_message || "").trim();
  const isDownloadComplete = downloadStatus === "complete";
  const isInstallStage = isDownloadComplete;
  const progress = resolveTaskDisplayProgress(task);
  const colors = progressColors(task);
  const title = task.game_title || task.game_name || task.file_name || "未命名任务";
  const installMessage = String(task.install_message || "").trim();
  const errorReason = String(task.error_reason || "").trim();
  const notice = String(task.notice || "").trim();
  const bundleMemberCount = Math.max(0, Number(task.bundle_member_count || 0));
  const resumeState = String(task.resume_state || "").trim().toLowerCase();
  const resumeMessage = String(task.resume_message || "").trim();
  const steamImportStatus = String(task.steam_import_status || "").trim().toLowerCase();
  const exeCandidates = Array.isArray(task.steam_exe_candidates) ? task.steam_exe_candidates : [];
  const steamNeedsRestart = Boolean(task.steam_needs_restart) && isTaskInstallReady(task) && steamImportStatus === "done";
  const needsExeSelection = Boolean(
    isInstallStage &&
      isTaskInstallReady(task) &&
      steamImportStatus === "needs_exe" &&
      exeCandidates.length > 1 &&
      options?.onSelectExe,
  );

  const stageText = (() => {
    if (resumeState === "resuming") return "正在续传";
    if (resumeState === "fallback_redownload") return "重新下载中";
    if (downloadStatus === "error") return downloadStatusText(downloadStatus);
    if (!isDownloadComplete) return downloadStatusText(downloadStatus);
    if (archiveState) {
      const text = archiveStateText(archiveState);
      if (text) return text;
    }
    if (installStatus === "failed") return "安装失败";
    if (installStatus === "installed") return "已安装";
    if (installStatus === "bundled") return "分卷";
    if (installStatus === "skipped" && installMessage.startsWith("分卷文件")) return "分卷";
    if (installStatus === "skipped") return "已跳过";
    if (installStatus === "canceled") return "已取消";
    return "安装中";
  })();

  const canCancel = Boolean(
    options?.onCancel &&
      ((!isDownloadComplete && ["active", "waiting", "paused", "error"].includes(downloadStatus)) ||
        isTaskInstallInFlight(task) ||
        isTaskClearable(task)),
  );
  const canPauseToggle = Boolean(
    options?.onPauseToggle && !isDownloadComplete && ["active", "waiting", "paused"].includes(downloadStatus),
  );
  const pauseGlyph = downloadStatus === "paused" ? "\u25B6" : "\u275A\u275A";
  const cancelGlyph = "\u2715";
  const cancelLabel =
    isTaskClearable(task)
      ? "清除"
      : !isDownloadComplete
        ? "取消"
        : "取消安装";

  const resolvedSecondaryText = (() => {
    if (installMessage) return installMessage;
    if (archiveState === "archive_incomplete" && archiveMissingParts.length > 0) {
      return `缺少分卷: ${String(archiveMissingParts[0] || "").trim()}`;
    }
    if (archiveState === "archive_validation_failed" && archiveErrorCode) {
      return `校验失败: ${archiveErrorCode}`;
    }
    if (archiveLastFailureMessage) return archiveLastFailureMessage;
    if (resumeMessage) return resumeMessage;
    if (errorReason) return errorReason;
    if (notice) return notice;
    return "";
  })();

  return (
    <div
      style={{
        width: "100%",
        padding: "8px 0",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <div
          style={{
            fontSize: "14px",
            fontWeight: 600,
            lineHeight: 1.35,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            maxWidth: "70%",
          }}
          title={title}
        >
          {title}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: "0 0 auto" }}>
          <div style={{ fontSize: "11px", color: colors.label }}>{stageText}</div>
          {canPauseToggle ? (
            <Focusable style={{ flex: "0 0 auto" }}>
              <DialogButton
                onClick={() => options?.onPauseToggle?.(task)}
                onOKButton={() => options?.onPauseToggle?.(task)}
                disabled={Boolean(options?.busy) || Boolean(options?.pausing)}
                onOKActionDescription={downloadStatus === "paused" ? "继续下载" : "暂停下载"}
                style={{
                  width: "28px",
                  minWidth: "28px",
                  height: "28px",
                  minHeight: "28px",
                  padding: 0,
                  borderRadius: "8px",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  background: downloadStatus === "paused" ? "rgba(107, 190, 110, 0.18)" : "rgba(255, 184, 64, 0.18)",
                  color: downloadStatus === "paused" ? "#e9ffe9" : "#fff0c9",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: "13px", lineHeight: 1 }}>{options?.pausing ? "…" : pauseGlyph}</span>
              </DialogButton>
            </Focusable>
          ) : null}
          {canCancel ? (
            <Focusable style={{ flex: "0 0 auto" }}>
              <DialogButton
                onClick={() => options?.onCancel?.(task)}
                onOKButton={() => options?.onCancel?.(task)}
                disabled={Boolean(options?.busy) || Boolean(options?.canceling)}
                onOKActionDescription={cancelLabel}
                style={{
                  width: "28px",
                  minWidth: "28px",
                  height: "28px",
                  minHeight: "28px",
                  padding: 0,
                  borderRadius: "8px",
                  border: "1px solid rgba(255, 255, 255, 0.26)",
                  background: "rgba(255, 106, 106, 0.2)",
                  color: "#ffe8e8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: "13px", lineHeight: 1 }}>{options?.canceling ? "…" : cancelGlyph}</span>
              </DialogButton>
            </Focusable>
          ) : null}
        </div>
      </div>

      <div
        style={{
          width: "100%",
          height: "8px",
          borderRadius: "999px",
          background: colors.track,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progress.toFixed(1)}%`,
            height: "100%",
            borderRadius: "999px",
            background: colors.fill,
            transition: "width 860ms linear",
          }}
        />
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11px", color: "#c9c9c9" }}>
        <span>{`进度 ${progress.toFixed(1)}%`}</span>
        <span>{isInstallStage ? "速度 -" : `速度 ${formatSpeed(task.speed)}`}</span>
      </div>

      {isInstallStage ? (
        <div style={{ fontSize: "11px", color: "#bcbcbc", lineHeight: 1.4 }}>
          {`安装：${
            archiveStateText(archiveState) || installStatusText(installStatus === "pending" ? "installing" : rawInstallStatus || "installing")
          }${resolvedSecondaryText ? ` | ${resolvedSecondaryText}` : ""}`}
        </div>
      ) : bundleMemberCount > 1 ? (
        <div style={{ fontSize: "11px", color: "#bcbcbc", lineHeight: 1.4 }}>
          {resolvedSecondaryText || `分卷下载中，共 ${bundleMemberCount} 个文件`}
        </div>
      ) : null}
      {needsExeSelection ? (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Focusable style={{ flex: "0 0 auto" }}>
            <DialogButton
              onClick={() => options?.onSelectExe?.(task)}
              onOKButton={() => options?.onSelectExe?.(task)}
              disabled={Boolean(options?.busy) || Boolean(options?.selectingExe)}
              style={{
                minWidth: "120px",
                height: "26px",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.26)",
                background: "rgba(208, 188, 255, 0.18)",
                color: "#f4ecff",
                padding: "0 10px",
              }}
            >
              {options?.selectingExe ? "处理中..." : "选择启动程序"}
            </DialogButton>
          </Focusable>
        </div>
      ) : null}
      {steamNeedsRestart ? (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Focusable style={{ flex: "0 0 auto" }}>
            <DialogButton
              onClick={() => {
                const taskId = String(task.task_id || "").trim() || "task";
                const restartTitle = String(task.game_title || task.game_name || task.file_name || "该游戏").trim() || "该游戏";
                showRestartSteamPrompt({
                  id: `steam-import:${taskId}:manual:${Date.now()}`,
                  message: `已导入「${restartTitle}」到 Steam 库，重启 Steam 后可立即生效。`,
                });
              }}
              onOKButton={() => {
                const taskId = String(task.task_id || "").trim() || "task";
                const restartTitle = String(task.game_title || task.game_name || task.file_name || "该游戏").trim() || "该游戏";
                showRestartSteamPrompt({
                  id: `steam-import:${taskId}:manual:${Date.now()}`,
                  message: `已导入「${restartTitle}」到 Steam 库，重启 Steam 后可立即生效。`,
                });
              }}
              style={{
                minWidth: "128px",
                height: "26px",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.28)",
                background: "rgba(67, 181, 129, 0.2)",
                color: "#eafff3",
                padding: "0 12px",
              }}
            >
              立即重启 Steam
            </DialogButton>
          </Focusable>
        </div>
      ) : null}
      {!resolvedSecondaryText && errorReason ? (
        <div style={{ fontSize: "11px", color: "#ff8e8e", lineHeight: 1.4 }}>{`错误：${errorReason}`}</div>
      ) : null}
      {!resolvedSecondaryText && resumeMessage ? <div style={{ fontSize: "11px", color: "#9dd7ff", lineHeight: 1.4 }}>{resumeMessage}</div> : null}
      {!resolvedSecondaryText && notice ? <div style={{ fontSize: "11px", color: "#ffd18b", lineHeight: 1.4 }}>{notice}</div> : null}
    </div>
  );
}

function ScreenOffDownloadGlobalOverlay() {
  const [viewState, setViewState] = useState<ScreenOffDownloadState>(() => getGlobalScreenOffDownloadState());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef<boolean>(false);

  useEffect(() => subscribeGlobalScreenOffDownloadState(() => setViewState(getGlobalScreenOffDownloadState())), []);

  useEffect(() => {
    if (!viewState.enabled) return;
    const handle = window.requestAnimationFrame(() => {
      rootRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(handle);
  }, [viewState.enabled]);

  useEffect(() => {
    if (!viewState.enabled) return;
    let cancelled = false;
    let timer = 0;

    const poll = async () => {
      try {
        const result = await getTianyiPanelState({
          poll_mode: PANEL_POLL_MODE_ACTIVE,
          visible: true,
          has_focus: document.hasFocus(),
        });
        if (cancelled || result.status !== "success" || !result.data) return;
        const nextState = normalizeScreenOffDownloadState(
          (result.data as unknown as { screen_off_download?: ScreenOffDownloadState }).screen_off_download || {},
        );
        setGlobalScreenOffDownloadState(nextState);
      } catch {
        // ignore
      } finally {
        if (!cancelled) {
          timer = window.setTimeout(() => {
            void poll();
          }, 700);
        }
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [viewState.enabled]);

  const requestExit = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    const previousState = getGlobalScreenOffDownloadState();
    setGlobalScreenOffDownloadState({ ...previousState, enabled: false });
    try {
      const result = await updateScreenOffDownloadMode({ enabled: false });
      if (result.status === "success" && result.data) {
        setGlobalScreenOffDownloadState(result.data);
      } else {
        setGlobalScreenOffDownloadState({ ...previousState, enabled: false });
      }
    } catch {
      setGlobalScreenOffDownloadState({ ...previousState, enabled: false });
    } finally {
      closingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!viewState.enabled) return;
    const pointerHandler = (event: Event) => {
      event.preventDefault?.();
      event.stopPropagation?.();
      void requestExit();
    };
    window.addEventListener("pointerdown", pointerHandler, true);
    document.addEventListener("pointerdown", pointerHandler, true);
    window.addEventListener("mousedown", pointerHandler, true);
    document.addEventListener("mousedown", pointerHandler, true);
    window.addEventListener("touchstart", pointerHandler, true);
    document.addEventListener("touchstart", pointerHandler, true);
    return () => {
      window.removeEventListener("pointerdown", pointerHandler, true);
      document.removeEventListener("pointerdown", pointerHandler, true);
      window.removeEventListener("mousedown", pointerHandler, true);
      document.removeEventListener("mousedown", pointerHandler, true);
      window.removeEventListener("touchstart", pointerHandler, true);
      document.removeEventListener("touchstart", pointerHandler, true);
    };
  }, [requestExit, viewState.enabled]);

  if (!viewState.enabled) return null;

  const progress = clampProgress(viewState.current_progress || 0);
  const title = viewState.current_title || (viewState.download_completed ? "下载已完成" : "等待下载开始");
  const statusLine = viewState.last_error
    ? viewState.last_error
    : `${viewState.current_stage_text || "处理中"}${viewState.current_speed > 0 ? ` · ${formatSpeed(viewState.current_speed)}` : ""}`;

  return (
    <Focusable
      style={{ width: "100vw", height: "100vh", display: "block" }}
      preferredFocus={true}
      onCancelButton={() => {
        void requestExit();
      }}
      onOptionsButton={() => {
        void requestExit();
      }}
      onMenuButton={() => {
        void requestExit();
      }}
      onCancel={() => {
        void requestExit();
      }}
    >
      <div
        ref={rootRef}
        tabIndex={0}
        onPointerDown={() => {
          void requestExit();
        }}
        onMouseDown={() => {
          void requestExit();
        }}
        onTouchStart={() => {
          void requestExit();
        }}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          background: "#000",
          color: "#fff",
          zIndex: 7003,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "auto",
          outline: "none",
        }}
      >
        <div
          style={{
            width: "min(208px, calc(100vw - 72px))",
            display: "grid",
            gap: "6px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 700,
              lineHeight: 1.15,
              textShadow: "0 6px 24px rgba(0,0,0,0.7)",
              wordBreak: "break-word",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "9px",
              lineHeight: 1.35,
              color: viewState.last_error ? "#ffb0b0" : "rgba(255,255,255,0.72)",
            }}
          >
            {statusLine}
          </div>
          <div
            style={{
              width: "100%",
              height: "4px",
              borderRadius: "999px",
              background: "rgba(255,255,255,0.12)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progress.toFixed(1)}%`,
                height: "100%",
                background: "#fff",
                transition: "width 560ms ease",
              }}
            />
          </div>
          <div style={{ fontSize: "10px", fontWeight: 600, letterSpacing: "0.04em" }}>{progress.toFixed(1)}%</div>
          <div style={{ fontSize: "8px", lineHeight: 1.35, color: "rgba(255,255,255,0.42)" }}>
            触摸屏幕或按 B 退出息屏下载
          </div>
        </div>
      </div>
    </Focusable>
  );
}

function RuntimeRepairGameSelectModal(props: {
  candidates: RuntimeRepairCandidate[];
  initialSelectedIds?: string[];
  onConfirm: (gameIds: string[]) => void;
  closeModal?: () => void;
}) {
  const [search, setSearch] = useState<string>("");
  const readyIds = useMemo(
    () => props.candidates.filter((item) => item.prefix_ready).map((item) => String(item.game_id || "")).filter(Boolean),
    [props.candidates],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    (props.initialSelectedIds || []).filter((item) => readyIds.includes(String(item || ""))),
  );

  const filteredCandidates = useMemo(() => {
    const keyword = String(search || "").trim().toLowerCase();
    if (!keyword) return props.candidates;
    return props.candidates.filter((item) => {
      const title = String(item.title || "").toLowerCase();
      const path = String(item.install_path || "").toLowerCase();
      return title.includes(keyword) || path.includes(keyword);
    });
  }, [props.candidates, search]);

  const toggleGame = useCallback((gameId: string, checked: boolean) => {
    const normalized = String(gameId || "").trim();
    if (!normalized) return;
    setSelectedIds((prev) => {
      const set = new Set(prev.map((item) => String(item || "").trim()).filter(Boolean));
      if (checked) set.add(normalized);
      else set.delete(normalized);
      return Array.from(set);
    });
  }, []);

  const okDisabledProps = ((!selectedIds.length ? ({ bOKDisabled: true } as any) : {}) as any);

  return (
    <ConfirmModal
      {...okDisabledProps}
      strTitle="选择 PC 游戏"
      strOKButtonText="下一步"
      strCancelButtonText="取消"
      onOK={() => {
        props.closeModal?.();
        props.onConfirm(selectedIds);
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <>
        <div style={{ fontSize: "12px", lineHeight: 1.5, opacity: 0.88 }}>
          {`可修复 ${readyIds.length} / ${props.candidates.length} 个已安装 PC 游戏。未生成 compatdata 的游戏会显示原因并禁用选择。`}
        </div>
        <div style={{ marginTop: "10px" }}>
          <TextField
            value={search}
            label="筛选"
            description="按游戏名或安装路径过滤"
            bShowClearAction={true}
            onChange={(event) => setSearch(getTextFieldValue(event))}
          />
        </div>
        <div style={{ display: "flex", gap: "8px", marginTop: "10px", marginBottom: "10px" }}>
          <ButtonItem layout="below" onClick={() => setSelectedIds(readyIds)}>
            全选可修复项
          </ButtonItem>
          <ButtonItem layout="below" onClick={() => setSelectedIds([])}>
            清空
          </ButtonItem>
        </div>
        <div style={{ maxHeight: "46vh", overflowY: "auto", display: "grid", gap: "8px" }}>
          {filteredCandidates.map((item) => {
            const gameId = String(item.game_id || "");
            const ready = Boolean(item.prefix_ready);
            const checked = selectedIds.includes(gameId);
            const description = ready
              ? `${item.install_path || "未记录路径"}${item.proton_tool ? ` | ${item.proton_tool}` : ""}`
              : item.prefix_message || "未就绪";
            return (
              <div
                key={`runtime_repair_game_${gameId}`}
                style={{
                  padding: "8px 10px",
                  background: ready ? "rgba(255,255,255,0.04)" : "rgba(255, 108, 108, 0.08)",
                  border: ready ? "1px solid rgba(255,255,255,0.06)" : "1px solid rgba(255, 108, 108, 0.16)",
                }}
              >
                <ToggleField
                  label={item.title || gameId || "未命名游戏"}
                  description={description}
                  checked={checked}
                  onChange={(value: boolean) => toggleGame(gameId, value)}
                  disabled={!ready}
                />
              </div>
            );
          })}
        </div>
      </>
    </ConfirmModal>
  );
}

function RuntimeRepairPackageSelectModal(props: {
  packages: RuntimeRepairPackage[];
  defaultSelectedIds: string[];
  selectedGameCount: number;
  onConfirm: (packageIds: string[]) => void;
  closeModal?: () => void;
}) {
  const defaultSelected = useMemo(
    () => props.defaultSelectedIds.map((item) => String(item || "").trim()).filter(Boolean),
    [props.defaultSelectedIds],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(defaultSelected);

  const togglePackage = useCallback((packageId: string, checked: boolean) => {
    const normalized = String(packageId || "").trim();
    if (!normalized) return;
    setSelectedIds((prev) => {
      const set = new Set(prev.map((item) => String(item || "").trim()).filter(Boolean));
      if (checked) set.add(normalized);
      else set.delete(normalized);
      return Array.from(set);
    });
  }, []);

  const packageIds = useMemo(
    () => props.packages.map((item) => String(item.package_id || "")).filter(Boolean),
    [props.packages],
  );
  const okDisabledProps = ((!selectedIds.length ? ({ bOKDisabled: true } as any) : {}) as any);

  return (
    <ConfirmModal
      {...okDisabledProps}
      strTitle="选择运行库"
      strOKButtonText="开始修复"
      strCancelButtonText="取消"
      onOK={() => {
        props.closeModal?.();
        props.onConfirm(selectedIds);
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <>
        <div style={{ fontSize: "12px", lineHeight: 1.5, opacity: 0.88 }}>
          {`将为已选 ${props.selectedGameCount} 个游戏依次安装所选运行库。默认勾选 VC++ 2015-2022（x64/x86）。`}
        </div>
        <div style={{ display: "flex", gap: "8px", marginTop: "10px", marginBottom: "10px" }}>
          <ButtonItem layout="below" onClick={() => setSelectedIds(defaultSelected)}>
            恢复默认
          </ButtonItem>
          <ButtonItem layout="below" onClick={() => setSelectedIds(packageIds)}>
            全选
          </ButtonItem>
          <ButtonItem layout="below" onClick={() => setSelectedIds([])}>
            清空
          </ButtonItem>
        </div>
        <div style={{ maxHeight: "46vh", overflowY: "auto", display: "grid", gap: "8px" }}>
          {props.packages.map((item) => {
            const packageId = String(item.package_id || "");
            const checked = selectedIds.includes(packageId);
            const sizeLabel = formatCatalogSizeLabel(item);
            const sizeText = sizeLabel ? ` | ${sizeLabel}` : "";
            const availabilityText = item.global_available ? "已检测到 CommonRedist" : "未检测到 CommonRedist（若游戏自带安装器仍可尝试）";
            return (
              <div
                key={`runtime_repair_pkg_${packageId}`}
                style={{
                  padding: "8px 10px",
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <ToggleField
                  label={item.label || packageId}
                  description={`${item.description || ""}${sizeText}\n${availabilityText}`}
                  checked={checked}
                  onChange={(value: boolean) => togglePackage(packageId, value)}
                />
              </div>
            );
          })}
        </div>
      </>
    </ConfirmModal>
  );
}

function CloudSaveRestoreModal(props: {
  loggedIn: boolean;
  closeModal?: () => void;
}) {
  const [cloudSaveRestoreState, setCloudSaveRestoreState] = useState<CloudSaveRestoreState>(EMPTY_CLOUD_SAVE_RESTORE_STATE);
  const [loadingRestoreOptions, setLoadingRestoreOptions] = useState<boolean>(false);
  const [loadingRestoreEntries, setLoadingRestoreEntries] = useState<boolean>(false);
  const [planningRestore, setPlanningRestore] = useState<boolean>(false);
  const [applyingRestore, setApplyingRestore] = useState<boolean>(false);
  const [restoreOptions, setRestoreOptions] = useState<CloudSaveRestoreGameOption[]>([]);
  const [selectedRestoreGameKey, setSelectedRestoreGameKey] = useState<string>("");
  const [selectedRestoreVersion, setSelectedRestoreVersion] = useState<string>("");
  const [restoreEntries, setRestoreEntries] = useState<CloudSaveRestoreEntry[]>([]);
  const [selectedRestoreEntryIds, setSelectedRestoreEntryIds] = useState<string[]>([]);
  const [targetCandidates, setTargetCandidates] = useState<string[]>([]);
  const [selectedRestoreTargetDir, setSelectedRestoreTargetDir] = useState<string>("");
  const restoreOptionsLoadingRef = useRef<boolean>(false);

  const selectedRestoreGame = useMemo(
    () => restoreOptions.find((item) => item.game_key === selectedRestoreGameKey) || null,
    [restoreOptions, selectedRestoreGameKey],
  );
  const restoreVersionOptions = useMemo(
    () =>
      (selectedRestoreGame?.versions || []).map((item) => ({
        data: item.version_name,
        label: (() => {
          const sizeLabel = formatCatalogSizeLabel(item);
          return sizeLabel
            ? `${item.display_time || item.version_name} | ${sizeLabel}`
            : `${item.display_time || item.version_name}`;
        })(),
      })),
    [selectedRestoreGame],
  );
  const restoreGameOptions = useMemo(
    () =>
      restoreOptions.map((item) => ({
        data: item.game_key,
        label: item.available
          ? `${item.game_title}（${item.versions.length} 个版本）`
          : `${item.game_title}（不可恢复：${item.reason || "无可用版本"}）`,
      })),
    [restoreOptions],
  );

  useEffect(() => {
    if (!restoreOptions.length) {
      setSelectedRestoreGameKey("");
      setSelectedRestoreVersion("");
      return;
    }
    const exists = restoreOptions.some((item) => item.game_key === selectedRestoreGameKey);
    if (!exists) {
      const fallback = restoreOptions.find((item) => item.available && item.versions.length > 0);
      setSelectedRestoreGameKey(String(fallback?.game_key || ""));
    }
  }, [restoreOptions, selectedRestoreGameKey]);

  useEffect(() => {
    if (!selectedRestoreGame) {
      setSelectedRestoreVersion("");
      return;
    }
    const exists = selectedRestoreGame.versions.some((item) => item.version_name === selectedRestoreVersion);
    if (!exists) {
      setSelectedRestoreVersion(String(selectedRestoreGame.versions[0]?.version_name || ""));
    }
  }, [selectedRestoreGame, selectedRestoreVersion]);

  useEffect(() => {
    setRestoreEntries([]);
    setSelectedRestoreEntryIds([]);
    setTargetCandidates([]);
    setSelectedRestoreTargetDir("");
  }, [selectedRestoreGameKey, selectedRestoreVersion]);

  const refreshCloudSaveRestoreStatus = useCallback(async () => {
    const result = await getTianyiCloudSaveRestoreStatus();
    if (result.status !== "success") {
      throw new Error(result.message || "读取恢复状态失败");
    }
    const nextState = normalizeCloudSaveRestoreState(result.data?.state);
    setCloudSaveRestoreState(nextState);
    if (Array.isArray(nextState.selected_entry_ids) && nextState.selected_entry_ids.length > 0) {
      setSelectedRestoreEntryIds((prev) => (prev.length > 0 ? prev : nextState.selected_entry_ids));
    }
    const nextTargetDir = String(nextState.selected_target_dir || "").trim();
    if (nextTargetDir) {
      setSelectedRestoreTargetDir((prev) => prev || nextTargetDir);
    }
  }, []);

  const refreshRestoreOptions = useCallback(
    async (quiet = false) => {
      if (restoreOptionsLoadingRef.current) return;
      restoreOptionsLoadingRef.current = true;
      setLoadingRestoreOptions(true);
      try {
        const result = await listTianyiCloudSaveRestoreOptions();
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "读取云存档列表失败");
        }
        const games = Array.isArray(result.data.games) ? result.data.games : [];
        setRestoreOptions(games);
        const fallback = games.find((item) => item.available && item.versions.length > 0);
        if (fallback) setSelectedRestoreGameKey((prev) => prev || String(fallback.game_key || ""));
        if (!quiet) {
          toaster.toast({ title: "DeckyStore", body: `已刷新云存档版本（游戏 ${games.length} 个）` });
        }
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        restoreOptionsLoadingRef.current = false;
        setLoadingRestoreOptions(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!props.loggedIn) return;
    let alive = true;
    (async () => {
      try {
        await refreshCloudSaveRestoreStatus();
        await refreshRestoreOptions(true);
      } catch (error) {
        if (alive) toaster.toast({ title: "DeckyStore", body: String(error) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [props.loggedIn, refreshCloudSaveRestoreStatus, refreshRestoreOptions]);

  useEffect(() => {
    if (!cloudSaveRestoreState.running) return;
    let alive = true;
    let timer = 0;
    const poll = async () => {
      if (!alive) return;
      try {
        await refreshCloudSaveRestoreStatus();
      } catch {
      } finally {
        if (alive) timer = window.setTimeout(poll, 1200);
      }
    };
    timer = window.setTimeout(poll, 1200);
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [cloudSaveRestoreState.running, refreshCloudSaveRestoreStatus]);

  const onLoadRestoreEntries = useCallback(async () => {
    if (loadingRestoreEntries) return;
    if (!selectedRestoreGame || !selectedRestoreVersion) {
      toaster.toast({ title: "DeckyStore", body: "请先选择游戏和版本" });
      return;
    }
    setLoadingRestoreEntries(true);
    try {
      const result = await listTianyiCloudSaveRestoreEntries({
        game_id: String(selectedRestoreGame.game_id || ""),
        game_key: String(selectedRestoreGame.game_key || ""),
        game_title: String(selectedRestoreGame.game_title || ""),
        version_name: String(selectedRestoreVersion || ""),
      });
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取存档项失败");
      }
      const rows = Array.isArray(result.data.entries) ? result.data.entries : [];
      setRestoreEntries(rows);
      setSelectedRestoreEntryIds(rows.map((item) => String(item.entry_id || "")).filter(Boolean));
      setTargetCandidates([]);
      setSelectedRestoreTargetDir("");
      toaster.toast({ title: "DeckyStore", body: `已读取存档项 ${rows.length} 个` });
      await refreshCloudSaveRestoreStatus();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setLoadingRestoreEntries(false);
    }
  }, [loadingRestoreEntries, refreshCloudSaveRestoreStatus, selectedRestoreGame, selectedRestoreVersion]);

  const toggleRestoreEntry = useCallback((entryId: string, checked: boolean) => {
    const id = String(entryId || "").trim();
    if (!id) return;
    setSelectedRestoreEntryIds((prev) => {
      const set = new Set(prev.map((item) => String(item || "").trim()).filter(Boolean));
      if (checked) set.add(id);
      else set.delete(id);
      return Array.from(set);
    });
  }, []);

  const runRestoreApply = useCallback(
    async (planId: string, confirmOverwrite: boolean) => {
      const normalizedPlanId = String(planId || "").trim();
      if (!normalizedPlanId) return;
      setApplyingRestore(true);
      try {
        const result = await applyTianyiCloudSaveRestore({
          plan_id: normalizedPlanId,
          confirm_overwrite: Boolean(confirmOverwrite),
        });
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "执行恢复失败");
        }
        toaster.toast({ title: "DeckyStore", body: String(result.data.message || "恢复流程已结束") });
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setApplyingRestore(false);
        await refreshCloudSaveRestoreStatus();
      }
    },
    [refreshCloudSaveRestoreStatus],
  );

  const onStartCloudSaveRestore = useCallback(async () => {
    if (planningRestore || applyingRestore) return;
    if (!selectedRestoreGame || !selectedRestoreVersion) {
      toaster.toast({ title: "DeckyStore", body: "请先选择要恢复的游戏和版本" });
      return;
    }
    if (!restoreEntries.length) {
      toaster.toast({ title: "DeckyStore", body: "请先读取存档项" });
      return;
    }
    if (!selectedRestoreEntryIds.length) {
      toaster.toast({ title: "DeckyStore", body: "请至少选择一个存档项" });
      return;
    }

    setPlanningRestore(true);
    try {
      const result = await planTianyiCloudSaveRestore({
        game_id: String(selectedRestoreGame.game_id || ""),
        game_key: String(selectedRestoreGame.game_key || ""),
        game_title: String(selectedRestoreGame.game_title || ""),
        version_name: String(selectedRestoreVersion || ""),
        selected_entry_ids: selectedRestoreEntryIds,
        target_dir: String(selectedRestoreTargetDir || ""),
      });
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "生成恢复计划失败");
      }

      const plan = result.data;
      const nextCandidates = Array.isArray(plan.target_candidates) ? plan.target_candidates : [];
      setTargetCandidates(nextCandidates);
      if (nextCandidates.length === 1) {
        setSelectedRestoreTargetDir(nextCandidates[0]);
      } else if (nextCandidates.length > 1 && !selectedRestoreTargetDir) {
        setSelectedRestoreTargetDir(nextCandidates[0]);
      }

      if (!plan.accepted) {
        toaster.toast({ title: "DeckyStore", body: String(plan.message || "请先完成恢复前置步骤") });
        await refreshCloudSaveRestoreStatus();
        return;
      }

      const planId = String(plan.plan_id || "");
      if (!planId) {
        throw new Error("恢复计划缺少 plan_id");
      }
      if (plan.requires_confirmation) {
        const samples = Array.isArray(plan.conflict_samples) ? plan.conflict_samples.slice(0, 5) : [];
        showModal(
          <ConfirmModal
            strTitle="确认覆盖存档"
            strDescription={
              `检测到 ${Number(plan.conflict_count || 0)} 个冲突文件，确认后会覆盖原有存档。` +
              (samples.length ? `\n\n示例：\n${samples.join("\n")}` : "")
            }
            strOKButtonText="确认覆盖"
            strCancelButtonText="取消"
            onOK={() => {
              void runRestoreApply(planId, true);
            }}
            onCancel={() => {
              void runRestoreApply(planId, false);
            }}
          />,
        );
      } else {
        await runRestoreApply(planId, false);
      }
      await refreshCloudSaveRestoreStatus();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setPlanningRestore(false);
    }
  }, [
    applyingRestore,
    planningRestore,
    refreshCloudSaveRestoreStatus,
    restoreEntries.length,
    runRestoreApply,
    selectedRestoreEntryIds,
    selectedRestoreGame,
    selectedRestoreTargetDir,
    selectedRestoreVersion,
  ]);

  const cloudSaveRestoreSummaryText = useMemo(() => {
    const current = cloudSaveRestoreState;
    if (current.running) {
      const stage = cloudSaveStageText(current.stage);
      return `${stage}：已恢复 ${current.restored_files} 个文件 / ${current.restored_entries} 个存档项`;
    }
    const last = current.last_result;
    if (last && String(last.status || "").trim()) {
      return `最近一次：${String(last.message || last.status || "未开始")}`;
    }
    return "尚未执行云存档恢复";
  }, [cloudSaveRestoreState]);

  const restoreBusy =
    loadingRestoreOptions ||
    loadingRestoreEntries ||
    planningRestore ||
    applyingRestore ||
    cloudSaveRestoreState.running;

  return (
    <ConfirmModal
      strTitle="下载云存档"
      strOKButtonText="关闭"
      strCancelButtonText="取消"
      onOK={() => {
        props.closeModal?.();
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <>
        {!props.loggedIn ? (
          <div style={{ fontSize: "12px", lineHeight: 1.6 }}>请先登录天翼云账号，再下载和恢复云存档。</div>
        ) : (
          <>
            <div style={{ fontSize: "12px", lineHeight: 1.6, marginBottom: "10px" }}>{cloudSaveRestoreSummaryText}</div>
            <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.88, marginBottom: "10px" }}>
              {`${cloudSaveRestoreState.message || "未开始"} | ${clampProgress(cloudSaveRestoreState.progress).toFixed(1)}%`}
            </div>
            <div style={{ display: "grid", gap: "10px", maxHeight: "56vh", overflowY: "auto" }}>
              <ButtonItem layout="below" onClick={() => void refreshRestoreOptions()} disabled={restoreBusy}>
                {loadingRestoreOptions ? "刷新中..." : "刷新云存档列表"}
              </ButtonItem>
              <DropdownItem
                label="选择游戏"
                description="按游戏分组显示云端版本"
                rgOptions={restoreGameOptions}
                selectedOption={selectedRestoreGameKey}
                disabled={restoreBusy || restoreGameOptions.length <= 0}
                onChange={(option) => setSelectedRestoreGameKey(String(option?.data || ""))}
              />
              <DropdownItem
                label="选择版本时间"
                description="按时间倒序"
                rgOptions={restoreVersionOptions}
                selectedOption={selectedRestoreVersion}
                disabled={restoreBusy || !selectedRestoreGame || restoreVersionOptions.length <= 0}
                onChange={(option) => setSelectedRestoreVersion(String(option?.data || ""))}
              />
              <ButtonItem
                layout="below"
                onClick={onLoadRestoreEntries}
                disabled={restoreBusy || !selectedRestoreGame || !selectedRestoreVersion}
              >
                {loadingRestoreEntries ? "读取中..." : "读取可选存档项"}
              </ButtonItem>

              {restoreEntries.length > 0 &&
                restoreEntries.map((entry) => {
                  const entryId = String(entry.entry_id || "");
                  const checked = selectedRestoreEntryIds.includes(entryId);
                  return (
                    <div
                      key={`restore_entry_${entryId}`}
                      style={{
                        padding: "8px 10px",
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid rgba(255,255,255,0.06)",
                      }}
                    >
                      <ToggleField
                        label={`${entry.entry_name || entryId}${entry.file_count ? `（${entry.file_count} 文件）` : ""}`}
                        checked={checked}
                        onChange={(value: boolean) => toggleRestoreEntry(entryId, value)}
                        disabled={restoreBusy}
                      />
                    </div>
                  );
                })}

              {restoreEntries.length > 0 && (
                <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                  <ButtonItem
                    layout="below"
                    onClick={() => {
                      setSelectedRestoreEntryIds(
                        restoreEntries.map((item) => String(item.entry_id || "")).filter(Boolean),
                      );
                    }}
                    disabled={restoreBusy}
                  >
                    全选
                  </ButtonItem>
                  <ButtonItem layout="below" onClick={() => setSelectedRestoreEntryIds([])} disabled={restoreBusy}>
                    清空
                  </ButtonItem>
                </div>
              )}

              {targetCandidates.length > 1 && (
                <DropdownItem
                  label="恢复目标目录"
                  description="检测到多个候选目录，请明确选择"
                  rgOptions={targetCandidates.map((path) => ({ data: path, label: path }))}
                  selectedOption={selectedRestoreTargetDir}
                  disabled={restoreBusy}
                  onChange={(option) => setSelectedRestoreTargetDir(String(option?.data || ""))}
                />
              )}

              <ButtonItem
                layout="below"
                onClick={onStartCloudSaveRestore}
                disabled={!selectedRestoreGame || !selectedRestoreVersion || !selectedRestoreEntryIds.length || restoreBusy}
              >
                {planningRestore ? "规划中..." : applyingRestore ? "恢复中..." : "下载并恢复云存档"}
              </ButtonItem>
            </div>
          </>
        )}
      </>
    </ConfirmModal>
  );
}

function formatLocalSaveImportPlatform(item: Partial<LocalSaveImportGameOption> | null | undefined): string {
  const platform = String(item?.platform || "").trim().toLowerCase();
  const emulatorId = String(item?.emulator_id || "").trim().toLowerCase();
  if (platform === "switch" || emulatorId === "eden") return "Switch";
  if (platform === "ps1" || emulatorId === "duckstation") return "PS1";
  if (platform === "ps2" || emulatorId === "pcsx2") return "PS2";
  if (platform === "psp" || emulatorId === "ppsspp") return "PSP";
  if (platform === "gba" || emulatorId === "mgba") return "GBA";
  return "PC";
}

function normalizeLocalSaveImportError(error: unknown): string {
  const text = String(error || "").trim();
  if (text.includes("Python exception")) {
    return "本地存档导入后端尚未完成重载，请先重启插件或重启 Steam 后再试";
  }
  return text || "本地存档导入失败";
}

function normalizeLocalSaveBackupError(error: unknown): string {
  const text = String(error || "").trim();
  if (text.includes("Python exception")) {
    return "本地存档备份后端尚未完成重载，请先重启插件或重启 Steam 后再试";
  }
  return text || "本地存档备份失败";
}

function normalizeEmulatorDownloadError(error: unknown, emulatorLabel: string): string {
  const text = String(error || "").trim();
  const normalized = text.replace(/^Error:\s*/i, "").trim();
  const lower = normalized.toLowerCase();
  if (
    normalized.includes("未登录") ||
    normalized.includes("登录态已失效") ||
    normalized.includes("请先登录天翼账号") ||
    normalized.includes("请先登录天翼云账号") ||
    lower.includes("unauthorized") ||
    lower.includes("forbidden")
  ) {
    return "请先登录天翼云账号";
  }
  if (normalized.includes("Python exception")) {
    return `${emulatorLabel} 模拟器下载后端尚未完成重载，请先重启插件或重启 Steam 后再试`;
  }
  return normalized || `${emulatorLabel} 模拟器下载失败`;
}

function formatInstalledEmulatorRepairPlatform(item: Partial<InstalledEmulatorRepairCandidate> | null | undefined): string {
  const platform = String(item?.platform || "").trim().toLowerCase();
  const emulatorId = String(item?.emulator_id || "").trim().toLowerCase();
  if (platform === "switch" || emulatorId === "eden") return "Switch";
  if (platform === "ps1" || emulatorId === "duckstation") return "PS1";
  if (platform === "ps2" || emulatorId === "pcsx2") return "PS2";
  if (platform === "ps3" || emulatorId === "rpcs3") return "PS3";
  if (platform === "psp" || emulatorId === "ppsspp") return "PSP";
  if (platform === "gba" || emulatorId === "mgba") return "GBA";
  if (platform === "nds" || emulatorId === "melonds") return "NDS";
  if (platform === "fc") return "FC";
  if (platform === "md") return "MD";
  if (platform === "arcade" || emulatorId === "mame") return "街机";
  return String(item?.platform || item?.emulator_id || "模拟器").trim() || "模拟器";
}

function normalizeEmulatorRepairError(error: unknown): string {
  const text = String(error || "").trim();
  if (text.includes("Python exception")) {
    return "模拟器修复后端尚未完成重载，请先重启插件或重启 Steam 后再试";
  }
  return text || "模拟器修复失败";
}

function EmulatorRepairSelectModal(props: {
  closeModal?: () => void;
  title?: string;
  statusPlaceholder?: string;
  preferredPlatform?: string;
  preferredEmulatorId?: string;
}) {
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);
  const [repairing, setRepairing] = useState<boolean>(false);
  const [candidates, setCandidates] = useState<InstalledEmulatorRepairCandidate[]>([]);
  const [selectedEmulatorId, setSelectedEmulatorId] = useState<string>("");
  const [statusText, setStatusText] = useState<string>("");
  const loadingRef = useRef<boolean>(false);

  const selectedCandidate = useMemo(
    () => candidates.find((item) => item.emulator_id === selectedEmulatorId) || null,
    [candidates, selectedEmulatorId],
  );
  const options = useMemo(
    () =>
      candidates.map((item) => ({
        data: String(item.emulator_id || ""),
        label: `${item.display_name} | ${formatInstalledEmulatorRepairPlatform(item)}`,
      })),
    [candidates],
  );
  const preferredPlatform = useMemo(
    () => String(props.preferredPlatform || "").trim().toLowerCase(),
    [props.preferredPlatform],
  );
  const preferredEmulatorId = useMemo(
    () => String(props.preferredEmulatorId || "").trim().toLowerCase(),
    [props.preferredEmulatorId],
  );

  const refreshCandidates = useCallback(async (quiet = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingCandidates(true);
    try {
      const result = await listInstalledEmulatorRepairCandidates();
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取可修复模拟器列表失败");
      }
      const emulators = Array.isArray(result.data.emulators) ? result.data.emulators : [];
      setCandidates(emulators);
      setSelectedEmulatorId((current) => {
        if (current && emulators.some((item) => item.emulator_id === current)) {
          return current;
        }
        const preferred =
          (preferredEmulatorId
            ? emulators.find((item) => String(item.emulator_id || "").trim().toLowerCase() === preferredEmulatorId)
            : null) ||
          (preferredPlatform
            ? emulators.find((item) => String(item.platform || "").trim().toLowerCase() === preferredPlatform)
            : null);
        return String(preferred?.emulator_id || emulators[0]?.emulator_id || "");
      });
      setStatusText(
        emulators.length > 0
          ? `检测到 ${emulators.length} 个已安装模拟器可处理`
          : props.statusPlaceholder || "未检测到可修复的已安装模拟器",
      );
      if (!quiet) {
        toaster.toast({
          title: "DeckyStore",
          body: emulators.length > 0 ? `已刷新可修复模拟器（${emulators.length} 个）` : "当前没有已安装模拟器可供修复",
        });
      }
    } catch (error) {
      const message = normalizeEmulatorRepairError(error);
      setStatusText(message);
      toaster.toast({ title: "DeckyStore", body: message });
    } finally {
      loadingRef.current = false;
      setLoadingCandidates(false);
    }
  }, [preferredEmulatorId, preferredPlatform, props.statusPlaceholder]);

  useEffect(() => {
    void refreshCandidates(true);
  }, [refreshCandidates]);

  useEffect(() => {
    if (!selectedCandidate) return;
    const message = String(selectedCandidate.message || "").trim();
    if (message) {
      setStatusText(message);
    }
  }, [selectedCandidate]);

  const onStartRepair = useCallback(async () => {
    if (!selectedCandidate || loadingCandidates || repairing) return;
    setRepairing(true);
    try {
      const result = await repairInstalledEmulator({
        emulator_id: String(selectedCandidate.emulator_id || ""),
      });
      if (result.status !== "success" || !result.data || !result.data.ok) {
        throw new Error(result.data?.message || result.message || "执行模拟器修复失败");
      }
      const data = result.data;
      const lines = Array.isArray(data.messages)
        ? data.messages.map((item) => String(item || "").trim()).filter(Boolean)
        : [];
      const summary = lines.slice(0, 3).join("；") || String(data.message || "模拟器修复已完成");
      setStatusText(summary);
      toaster.toast({
        title: "DeckyStore",
        body: `${String(data.display_name || selectedCandidate.display_name || "模拟器")}：${summary}`,
      });
      await refreshCandidates(true);
      props.closeModal?.();
    } catch (error) {
      const message = normalizeEmulatorRepairError(error);
      setStatusText(message);
      toaster.toast({ title: "DeckyStore", body: message });
    } finally {
      setRepairing(false);
    }
  }, [loadingCandidates, props.closeModal, refreshCandidates, repairing, selectedCandidate]);

  const busy = loadingCandidates || repairing;
  const okDisabledProps = ((!selectedCandidate || busy ? ({ bOKDisabled: true } as any) : {}) as any);

  return (
    <ConfirmModal
      {...okDisabledProps}
      strTitle={props.title || "修复模拟器配置"}
      strOKButtonText={repairing ? "修复中..." : "开始修复"}
      strCancelButtonText="取消"
      onOK={() => {
        void onStartRepair();
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <div style={{ display: "grid", gap: "10px", maxHeight: "56vh", overflowY: "auto" }}>
        <ButtonItem layout="below" onClick={() => void refreshCandidates()} disabled={busy}>
          {loadingCandidates ? "刷新中..." : "刷新已安装模拟器"}
        </ButtonItem>
        <DropdownItem
          label="选择已安装模拟器"
          description="仅展示当前已安装且支持修复的模拟器"
          rgOptions={options}
          selectedOption={selectedEmulatorId}
          disabled={busy || options.length <= 0}
          onChange={(option) => setSelectedEmulatorId(String(option?.data || ""))}
        />
        <div
          style={{
            fontSize: "11px",
            lineHeight: 1.55,
            opacity: 0.88,
            padding: "8px 10px",
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.06)",
            wordBreak: "break-word",
          }}
        >
          {statusText || props.statusPlaceholder || "请选择一个已安装模拟器后执行修复"}
        </div>
        {selectedCandidate && (
          <div
            style={{
              fontSize: "11px",
              lineHeight: 1.55,
              opacity: 0.76,
              padding: "8px 10px",
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.05)",
              wordBreak: "break-all",
            }}
          >
            {`安装目录：${selectedCandidate.root_dir || "-"}\n启动文件：${selectedCandidate.exe_path || "-"}`}
          </div>
        )}
      </div>
    </ConfirmModal>
  );
}

function LocalSaveImportModal(props: {
  closeModal?: () => void;
}) {
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);
  const [planningImport, setPlanningImport] = useState<boolean>(false);
  const [applyingImport, setApplyingImport] = useState<boolean>(false);
  const [candidates, setCandidates] = useState<LocalSaveImportGameOption[]>([]);
  const [selectedGameKey, setSelectedGameKey] = useState<string>("");
  const [selectedSourcePath, setSelectedSourcePath] = useState<string>("");
  const [targetCandidates, setTargetCandidates] = useState<string[]>([]);
  const [selectedTargetDir, setSelectedTargetDir] = useState<string>("");
  const loadingRef = useRef<boolean>(false);

  const selectedGame = useMemo(
    () => candidates.find((item) => item.game_key === selectedGameKey) || null,
    [candidates, selectedGameKey],
  );
  const gameOptions = useMemo(
    () =>
      candidates.map((item) => ({
        data: item.game_key,
        label: `${item.game_title} | ${formatLocalSaveImportPlatform(item)}`,
      })),
    [candidates],
  );

  useEffect(() => {
    if (!candidates.length) {
      setSelectedGameKey("");
      return;
    }
    const exists = candidates.some((item) => item.game_key === selectedGameKey);
    if (!exists) {
      setSelectedGameKey(String(candidates[0]?.game_key || ""));
    }
  }, [candidates, selectedGameKey]);

  useEffect(() => {
    setTargetCandidates([]);
    setSelectedTargetDir("");
  }, [selectedGameKey, selectedSourcePath]);

  const refreshCandidates = useCallback(async (quiet = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingCandidates(true);
    try {
      const result = await listTianyiLocalSaveImportCandidates();
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取已安装游戏失败");
      }
      const games = Array.isArray(result.data.games) ? result.data.games : [];
      setCandidates(games);
      if (!quiet) {
        toaster.toast({ title: "DeckyStore", body: `已刷新可导入游戏列表（${games.length} 个）` });
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveImportError(error) });
    } finally {
      loadingRef.current = false;
      setLoadingCandidates(false);
    }
  }, []);

  useEffect(() => {
    void refreshCandidates(true);
  }, [refreshCandidates]);

  const onPickSourceFile = useCallback(async () => {
    try {
      const path = await pickLocalFile(selectedSourcePath || selectedGame?.install_path || "/home/deck");
      if (!path) return;
      setSelectedSourcePath(path);
      toaster.toast({ title: "DeckyStore", body: `已选择本地存档文件：${path}` });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveImportError(error) });
    }
  }, [selectedGame?.install_path, selectedSourcePath]);

  const onPickSourceFolder = useCallback(async () => {
    try {
      const path = await pickFolder(selectedSourcePath || selectedGame?.install_path || "/home/deck");
      if (!path) return;
      setSelectedSourcePath(path);
      toaster.toast({ title: "DeckyStore", body: `已选择本地存档目录：${path}` });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveImportError(error) });
    }
  }, [selectedGame?.install_path, selectedSourcePath]);

  const runLocalImportApply = useCallback(async (planId: string, confirmOverwrite: boolean) => {
    const normalizedPlanId = String(planId || "").trim();
    if (!normalizedPlanId) return;
    setApplyingImport(true);
    try {
      const result = await applyTianyiLocalSaveImport({
        plan_id: normalizedPlanId,
        confirm_overwrite: Boolean(confirmOverwrite),
      });
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "执行本地存档导入失败");
      }
      toaster.toast({ title: "DeckyStore", body: String(result.data.message || "本地存档导入流程已结束") });
      if (String(result.data.status || "").trim() === "success") {
        props.closeModal?.();
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveImportError(error) });
    } finally {
      setApplyingImport(false);
    }
  }, [props]);

  const onStartLocalImport = useCallback(async () => {
    if (planningImport || applyingImport) return;
    if (!selectedGame) {
      toaster.toast({ title: "DeckyStore", body: "请先选择游戏" });
      return;
    }
    if (!selectedSourcePath) {
      toaster.toast({ title: "DeckyStore", body: "请先选择本地存档文件或目录" });
      return;
    }

    setPlanningImport(true);
    try {
      const result = await planTianyiLocalSaveImport({
        game_id: String(selectedGame.game_id || ""),
        game_key: String(selectedGame.game_key || ""),
        game_title: String(selectedGame.game_title || ""),
        source_path: String(selectedSourcePath || ""),
        target_dir: String(selectedTargetDir || ""),
      });
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "生成本地存档导入计划失败");
      }

      const plan = result.data;
      const nextCandidates = Array.isArray(plan.target_candidates) ? plan.target_candidates : [];
      setTargetCandidates(nextCandidates);
      if (String(plan.selected_target_dir || "").trim()) {
        setSelectedTargetDir(String(plan.selected_target_dir || "").trim());
      } else if (nextCandidates.length > 0) {
        setSelectedTargetDir((prev) => prev || nextCandidates[0] || "");
      }

      if (!plan.accepted) {
        toaster.toast({ title: "DeckyStore", body: String(plan.message || "请先完成导入前置步骤") });
        return;
      }

      const planId = String(plan.plan_id || "").trim();
      if (!planId) {
        throw new Error("导入计划缺少 plan_id");
      }

      if (plan.requires_confirmation) {
        const samples = Array.isArray(plan.conflict_samples) ? plan.conflict_samples.slice(0, 5) : [];
        showModal(
          <ConfirmModal
            strTitle="确认覆盖本地存档"
            strDescription={
              `检测到 ${Number(plan.conflict_count || 0)} 个冲突文件，确认后会覆盖目标目录中的现有存档。` +
              (samples.length ? `\n\n示例：\n${samples.join("\n")}` : "")
            }
            strOKButtonText="确认覆盖"
            strCancelButtonText="取消"
            onOK={() => {
              void runLocalImportApply(planId, true);
            }}
            onCancel={() => {
              void runLocalImportApply(planId, false);
            }}
          />,
        );
      } else {
        await runLocalImportApply(planId, false);
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveImportError(error) });
    } finally {
      setPlanningImport(false);
    }
  }, [applyingImport, planningImport, runLocalImportApply, selectedGame, selectedSourcePath, selectedTargetDir]);

  const importBusy = loadingCandidates || planningImport || applyingImport;
  const okDisabledProps = (
    (!selectedGame || !selectedSourcePath || importBusy ? ({ bOKDisabled: true } as any) : {}) as any
  );

  return (
    <ConfirmModal
      {...okDisabledProps}
      strTitle="导入本地存档"
      strOKButtonText={planningImport ? "规划中..." : applyingImport ? "导入中..." : "导入"}
      strCancelButtonText="取消"
      onOK={() => {
        void onStartLocalImport();
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <div style={{ display: "grid", gap: "10px", maxHeight: "56vh", overflowY: "auto" }}>
        <DropdownItem
          label="选择游戏"
          rgOptions={gameOptions}
          selectedOption={selectedGameKey}
          disabled={importBusy || gameOptions.length <= 0}
          onChange={(option) => setSelectedGameKey(String(option?.data || ""))}
        />
        <div style={{ display: "flex", gap: "8px", width: "100%" }}>
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <ButtonItem layout="below" onClick={onPickSourceFile} disabled={importBusy || !selectedGame}>
              选择存档文件
            </ButtonItem>
          </div>
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <ButtonItem layout="below" onClick={onPickSourceFolder} disabled={importBusy || !selectedGame}>
              选择存档目录
            </ButtonItem>
          </div>
        </div>
        <div
          style={{
            fontSize: "11px",
            lineHeight: 1.5,
            opacity: 0.84,
            padding: "8px 10px",
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.06)",
            wordBreak: "break-all",
          }}
        >
          {selectedSourcePath ? `当前本地存档：${selectedSourcePath}` : "尚未选择本地存档"}
        </div>
        {targetCandidates.length > 1 && (
          <DropdownItem
            label="导入目标目录"
            rgOptions={targetCandidates.map((path) => ({ data: path, label: path }))}
            selectedOption={selectedTargetDir}
            disabled={importBusy}
            onChange={(option) => setSelectedTargetDir(String(option?.data || ""))}
          />
        )}
      </div>
    </ConfirmModal>
  );
}

function LocalSaveBackupModal(props: {
  closeModal?: () => void;
}) {
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);
  const [backingUp, setBackingUp] = useState<boolean>(false);
  const [candidates, setCandidates] = useState<LocalSaveImportGameOption[]>([]);
  const [selectedGameKey, setSelectedGameKey] = useState<string>("");
  const loadingRef = useRef<boolean>(false);

  const selectedGame = useMemo(
    () => candidates.find((item) => item.game_key === selectedGameKey) || null,
    [candidates, selectedGameKey],
  );
  const gameOptions = useMemo(
    () =>
      candidates.map((item) => ({
        data: String(item.game_key || ""),
        label: `${item.game_title} | ${formatLocalSaveImportPlatform(item)}`,
      })),
    [candidates],
  );

  const refreshCandidates = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingCandidates(true);
    try {
      const result = await listTianyiLocalSaveImportCandidates();
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取本地存档备份候选失败");
      }
      const games = Array.isArray(result.data.games) ? result.data.games : [];
      setCandidates(games);
      setSelectedGameKey((current) => {
        if (current && games.some((item) => item.game_key === current)) {
          return current;
        }
        return String(games[0]?.game_key || "");
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveBackupError(error) });
    } finally {
      loadingRef.current = false;
      setLoadingCandidates(false);
    }
  }, []);

  useEffect(() => {
    void refreshCandidates();
  }, [refreshCandidates]);

  const onStartBackup = useCallback(async () => {
    if (!selectedGame || loadingCandidates || backingUp) return;
    setBackingUp(true);
    try {
      const result = await backupTianyiLocalSaveToInstall({
        game_id: String(selectedGame.game_id || ""),
        game_key: String(selectedGame.game_key || ""),
        game_title: String(selectedGame.game_title || ""),
      });
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "本地存档备份失败");
      }
      const data = result.data;
      toaster.toast({
        title: "DeckyStore",
        body: `${String(data.message || "本地存档备份完成")}：${String(data.backup_dir || "")}`,
      });
      props.closeModal?.();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: normalizeLocalSaveBackupError(error) });
    } finally {
      setBackingUp(false);
    }
  }, [backingUp, loadingCandidates, props, selectedGame]);

  const backupBusy = loadingCandidates || backingUp;
  const okDisabledProps = ((!selectedGame || backupBusy ? ({ bOKDisabled: true } as any) : {}) as any);
  const backupHint = selectedGame?.install_path
    ? `备份目录：${selectedGame.install_path}/saveback`
    : "备份目录：安装目录/saveback";

  return (
    <ConfirmModal
      {...okDisabledProps}
      strTitle="本地存档备份"
      strOKButtonText={backingUp ? "备份中..." : "开始备份"}
      strCancelButtonText="取消"
      onOK={() => {
        void onStartBackup();
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <div style={{ display: "grid", gap: "10px", maxHeight: "56vh", overflowY: "auto" }}>
        <DropdownItem
          label="选择游戏"
          rgOptions={gameOptions}
          selectedOption={selectedGameKey}
          disabled={backupBusy || gameOptions.length <= 0}
          onChange={(option) => setSelectedGameKey(String(option?.data || ""))}
        />
        <div
          style={{
            fontSize: "11px",
            lineHeight: 1.5,
            opacity: 0.84,
            padding: "8px 10px",
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.06)",
            wordBreak: "break-all",
          }}
        >
          {backupHint}
        </div>
      </div>
    </ConfirmModal>
  );
}

function SteamExeSelectModal(props: {
  taskTitle: string;
  installPath: string;
  candidates: string[];
  onConfirm: (exeRelPath: string) => void;
  closeModal?: () => void;
}) {
  const options = useMemo(
    () =>
      (Array.isArray(props.candidates) ? props.candidates : [])
        .map((rel) => String(rel || "").trim())
        .filter(Boolean)
        .map((rel) => ({ data: rel, label: rel })),
    [props.candidates],
  );
  const [selected, setSelected] = useState<string>(() => String(options[0]?.data || ""));
  useEffect(() => {
    setSelected(String(options[0]?.data || ""));
  }, [options]);

  const description = `检测到多个可执行文件，请选择要加入 Steam 的启动程序。\n\n游戏：${props.taskTitle || "-"}\n安装目录：${
    props.installPath || "-"
  }\n\n提示：已自动排除 uninstall.exe`;

  return (
    <ConfirmModal
      strTitle="选择启动程序"
      strDescription={description}
      strOKButtonText="加入 Steam"
      strCancelButtonText="稍后"
      onOK={() => {
        if (!selected) return;
        props.closeModal?.();
        props.onConfirm(selected);
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <DropdownItem
        label="启动程序"
        rgOptions={options}
        selectedOption={selected}
        onChange={(option) => setSelected(String(option?.data || ""))}
      />
    </ConfirmModal>
  );
}

function StorageMountSelectModal(props: {
  title: string;
  description: string;
  mounts: StorageMount[];
  onConfirm: (mount: StorageMount) => void;
  closeModal?: () => void;
}) {
  const options = useMemo(
    () =>
      (Array.isArray(props.mounts) ? props.mounts : [])
        .map((mount) => ({
          data: String(mount.path || "").trim(),
          label: (() => {
            const label = String(mount.label || mount.path || "").trim();
            const free = Number(mount.free_bytes || 0);
            const total = Number(mount.total_bytes || 0);
            if (free > 0 && total > 0) {
              return `${label}（可用 ${formatBytes(free)} / ${formatBytes(total)}）`;
            }
            return label || String(mount.path || "").trim();
          })(),
        }))
        .filter((item) => Boolean(item.data)),
    [props.mounts],
  );
  const [selected, setSelected] = useState<string>(() => String(options[0]?.data || ""));
  useEffect(() => {
    setSelected(String(options[0]?.data || ""));
  }, [options]);

  return (
    <ConfirmModal
      strTitle={props.title}
      strDescription={props.description}
      strOKButtonText="使用此设备"
      strCancelButtonText="取消"
      onOK={() => {
        const path = String(selected || "").trim();
        if (!path) return;
        const mount = (Array.isArray(props.mounts) ? props.mounts : []).find((item) => String(item.path || "") === path);
        if (!mount) return;
        props.closeModal?.();
        props.onConfirm(mount);
      }}
      onCancel={() => {
        props.closeModal?.();
      }}
    >
      <DropdownItem
        label="外接设备"
        rgOptions={options}
        selectedOption={selected}
        onChange={(option) => setSelected(String(option?.data || ""))}
      />
    </ConfirmModal>
  );
}

function openExternalUrl(rawUrl: string): void {
  const url = String(rawUrl || "").trim();
  if (!url) return;

  try {
    Navigation.NavigateToExternalWeb(url);
    return;
  } catch {
    // 忽略并回退到备用跳转。
  }

  try {
    const steamClient = (window as unknown as {
      SteamClient?: { Browser?: { OpenUrl?: (u: string) => void } };
    }).SteamClient;
    if (steamClient?.Browser?.OpenUrl) {
      steamClient.Browser.OpenUrl(url);
      return;
    }
  } catch {
    // 忽略并回退到 window.open。
  }

  const popup = window.open(url, "_blank");
  if (!popup) window.location.href = url;
}

function buildBaiduOauthAuthorizeUrl(appKey: string, state = "freedeck_baidu_openapi"): string {
  const clientId = String(appKey || "").trim();
  if (!clientId) return "";
  const params = new URLSearchParams();
  params.set("response_type", "code");
  params.set("client_id", clientId);
  params.set("redirect_uri", "oob");
  params.set("scope", "basic,netdisk");
  params.set("state", String(state || "").trim() || "freedeck_baidu_openapi");
  params.set("display", "page");
  return `https://openapi.baidu.com/oauth/2.0/authorize?${params.toString()}`;
}

function LoginBridgePage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [url, setUrl] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    let alive = true;
    try {
      Router.CloseSideMenus?.();
    } catch {
      // ignore
    }

    void (async () => {
      try {
        const result = await getTianyiLoginUrl();
        if (!alive) return;
        if (result.status !== "success") {
          throw new Error(describeOpenError(result, "获取登录地址失败"));
        }
        const baseUrl = String(result.url || result.data?.url || "").trim();
        if (!baseUrl) throw new Error("登录地址为空");
        setUrl(withQuery(baseUrl, { ts: Date.now() }));
      } catch (error) {
        if (!alive) return;
        setErrorMessage(String(error));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const data = event?.data as Record<string, unknown> | null;
      if (!data || typeof data !== "object") return;
      const type = String(data.type || "").trim();
      if (type !== "freedeck:login_bridge:navigate") return;
      const target = String(data.target || "").trim().toLowerCase();
      if (target !== "library") return;
      try {
        Navigation.Navigate(LIBRARY_ROUTE_FULL);
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: `返回游戏列表失败：${error}` });
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        {loading ? (
          <FreedeckLoadingIndicator text="登录页加载中..." minHeight={220} />
        ) : url ? (
          <iframe src={url} style={{ width: "100%", height: "100%", border: "0" }} />
        ) : (
          <div style={{ padding: "12px 16px" }}>加载失败：{errorMessage || "-"}</div>
        )}
      </div>
    </div>
  );
}

function withQuery(rawUrl: string, query: Record<string, string | number | boolean | null | undefined>): string {
  const urlText = String(rawUrl || "").trim();
  if (!urlText) return "";
  try {
    const url = new URL(urlText);
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      const encoded = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
      url.searchParams.set(key, encoded);
    }
    return url.toString();
  } catch {
    return urlText;
  }
}

function describeOpenError(result: ApiResponse<UrlResponse>, fallback: string): string {
  const message = String(result.message || fallback);
  const reason = String(result.reason || "").trim();
  if (!reason) return message;
  if (!result.diagnostics) return `${message}（${reason}）`;
  try {
    return `${message}（${reason}）\n${JSON.stringify(result.diagnostics)}`;
  } catch {
    return `${message}（${reason}）`;
  }
}

function toPayload(settings: SettingsState, patch: Partial<SettingsState> = {}): SettingsPayload {
  const payload: SettingsPayload = {
    split_count: Math.max(1, Math.min(64, Number(settings.split_count || 16))),
    aria2_fast_mode: Boolean(settings.aria2_fast_mode),
    force_ipv4: Boolean(settings.force_ipv4),
    auto_switch_line: Boolean(settings.auto_switch_line),
    page_size: Math.max(10, Math.min(200, Number(settings.page_size || 50))),
    auto_delete_package: Boolean(settings.auto_delete_package),
    auto_install: true,
    lsfg_enabled: Boolean(settings.lsfg_enabled),
    emulator_crt_enabled: Boolean(settings.emulator_crt_enabled),
    show_playtime_widget: Boolean(settings.show_playtime_widget),
    show_freedeck_library_entry: Boolean(settings.show_freedeck_library_entry),
    cloud_save_auto_upload: Boolean(settings.cloud_save_auto_upload),
    cloud_save_prefer_baidu_openapi: Boolean(settings.cloud_save_prefer_baidu_openapi),
    screen_off_download_auto_suspend: Boolean(settings.screen_off_download_auto_suspend),
  };
  const downloadDir = String(settings.download_dir || "").trim();
  const installDir = String(settings.install_dir || "").trim();
  const emulatorDir = String(settings.emulator_dir || "").trim();
  if (Object.prototype.hasOwnProperty.call(patch, "download_dir") || downloadDir) {
    payload.download_dir = downloadDir;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "install_dir") || installDir) {
    payload.install_dir = installDir;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "emulator_dir")) {
    payload.emulator_dir = emulatorDir;
  }
  const alistBaseUrl = String(settings.alist_base_url || "").trim();
  const alistToken = String(settings.alist_token || "").trim();
  const alistRemotePath = String(settings.alist_remote_path || "").trim();
  if (Object.prototype.hasOwnProperty.call(patch, "alist_base_url") || alistBaseUrl) {
    payload.alist_base_url = alistBaseUrl;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "alist_token") || alistToken) {
    payload.alist_token = alistToken;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "alist_remote_path") || alistRemotePath) {
    payload.alist_remote_path = alistRemotePath;
  }
  return payload;
}

function normalizeScreenOffDownloadState(raw: Partial<ScreenOffDownloadState> | null | undefined): ScreenOffDownloadState {
  return {
    enabled: Boolean(raw?.enabled),
    auto_suspend_after_complete: Boolean(raw?.auto_suspend_after_complete),
    inhibit_active: Boolean(raw?.inhibit_active),
    active_tasks: Math.max(0, Number(raw?.active_tasks || 0)),
    current_task_id: String(raw?.current_task_id || ""),
    current_title: String(raw?.current_title || ""),
    current_stage_text: String(raw?.current_stage_text || "") || "等待下载开始",
    current_progress: clampProgress(Number(raw?.current_progress || 0)),
    current_speed: Math.max(0, Number(raw?.current_speed || 0)),
    had_active_tasks: Boolean(raw?.had_active_tasks),
    download_completed: Boolean(raw?.download_completed),
    message: String(raw?.message || "") || "未开启",
    last_error: String(raw?.last_error || ""),
    updated_at: Math.max(0, Number(raw?.updated_at || 0)),
  };
}

function resolveFreedeckLocalApiOrigin(libraryUrl = ""): string {
  const candidate = String(libraryUrl || "").trim();
  if (candidate) {
    try {
      return new URL(candidate).origin;
    } catch {
      // ignore
    }
  }
  return LOCAL_API_ORIGIN_FALLBACK;
}

async function postFreedeckLocalJson(
  path: string,
  payload: Record<string, unknown>,
  libraryUrl = "",
): Promise<Record<string, unknown>> {
  const origin = resolveFreedeckLocalApiOrigin(libraryUrl);
  const response = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload || {}),
  });
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  if (!response.ok) {
    throw new Error(String(parsed?.message || text || `请求失败：${response.status}`));
  }
  if (String(parsed?.status || "").trim().toLowerCase() === "error") {
    throw new Error(String(parsed?.message || "请求失败"));
  }
  return parsed;
}

function normalizeCloudSaveUploadState(raw: Partial<CloudSaveUploadState> | undefined): CloudSaveUploadState {
  const source = raw || {};
  const lastRaw = source.last_result || EMPTY_CLOUD_SAVE_STATE.last_result;
  return {
    ...EMPTY_CLOUD_SAVE_STATE,
    ...source,
    provider: String(source.provider || ""),
    stage: String(source.stage || "idle"),
    message: String(source.message || "未开始"),
    reason: String(source.reason || ""),
    running: Boolean(source.running),
    progress: clampProgress(Number(source.progress || 0)),
    current_game: String(source.current_game || ""),
    total_games: Math.max(0, Number(source.total_games || 0)),
    processed_games: Math.max(0, Number(source.processed_games || 0)),
    uploaded: Math.max(0, Number(source.uploaded || 0)),
    skipped: Math.max(0, Number(source.skipped || 0)),
    failed: Math.max(0, Number(source.failed || 0)),
    results: Array.isArray(source.results) ? source.results : [],
    last_result: {
      ...EMPTY_CLOUD_SAVE_STATE.last_result,
      ...lastRaw,
      provider: String(lastRaw.provider || ""),
      stage: String(lastRaw.stage || ""),
      reason: String(lastRaw.reason || ""),
      message: String(lastRaw.message || ""),
      timestamp: String(lastRaw.timestamp || ""),
      started_at: Math.max(0, Number(lastRaw.started_at || 0)),
      finished_at: Math.max(0, Number(lastRaw.finished_at || 0)),
      total_games: Math.max(0, Number(lastRaw.total_games || 0)),
      processed_games: Math.max(0, Number(lastRaw.processed_games || 0)),
      uploaded: Math.max(0, Number(lastRaw.uploaded || 0)),
      skipped: Math.max(0, Number(lastRaw.skipped || 0)),
      failed: Math.max(0, Number(lastRaw.failed || 0)),
      results: Array.isArray(lastRaw.results) ? lastRaw.results : [],
    },
  };
}

function normalizeCloudSaveRestoreState(raw: Partial<CloudSaveRestoreState> | undefined): CloudSaveRestoreState {
  const source = raw || {};
  const lastRaw = source.last_result || EMPTY_CLOUD_SAVE_RESTORE_STATE.last_result;
  return {
    ...EMPTY_CLOUD_SAVE_RESTORE_STATE,
    ...source,
    stage: String(source.stage || "idle"),
    message: String(source.message || "未开始"),
    reason: String(source.reason || ""),
    running: Boolean(source.running),
    progress: clampProgress(Number(source.progress || 0)),
    target_game_id: String(source.target_game_id || ""),
    target_game_title: String(source.target_game_title || ""),
    target_game_key: String(source.target_game_key || ""),
    target_version: String(source.target_version || ""),
    selected_entry_ids: Array.isArray(source.selected_entry_ids) ? source.selected_entry_ids : [],
    selected_target_dir: String(source.selected_target_dir || ""),
    requires_confirmation: Boolean(source.requires_confirmation),
    conflict_count: Math.max(0, Number(source.conflict_count || 0)),
    conflict_samples: Array.isArray(source.conflict_samples) ? source.conflict_samples : [],
    restored_files: Math.max(0, Number(source.restored_files || 0)),
    restored_entries: Math.max(0, Number(source.restored_entries || 0)),
    results: Array.isArray(source.results) ? source.results : [],
    last_result: {
      ...EMPTY_CLOUD_SAVE_RESTORE_STATE.last_result,
      ...lastRaw,
      status: String(lastRaw.status || ""),
      reason: String(lastRaw.reason || ""),
      message: String(lastRaw.message || ""),
      target_dir: String(lastRaw.target_dir || ""),
      restored_files: Math.max(0, Number(lastRaw.restored_files || 0)),
      restored_entries: Math.max(0, Number(lastRaw.restored_entries || 0)),
      conflicts_overwritten: Math.max(0, Number(lastRaw.conflicts_overwritten || 0)),
      results: Array.isArray(lastRaw.results) ? lastRaw.results : [],
    },
  };
}

function normalizeRuntimeRepairState(raw: Partial<RuntimeRepairState> | undefined): RuntimeRepairState {
  const source = raw || {};
  const lastRaw = source.last_result || EMPTY_RUNTIME_REPAIR_STATE.last_result;
  return {
    ...EMPTY_RUNTIME_REPAIR_STATE,
    ...source,
    stage: String(source.stage || "idle"),
    message: String(source.message || "未开始"),
    reason: String(source.reason || ""),
    running: Boolean(source.running),
    progress: clampProgress(Number(source.progress || 0)),
    total_games: Math.max(0, Number(source.total_games || 0)),
    processed_games: Math.max(0, Number(source.processed_games || 0)),
    total_steps: Math.max(0, Number(source.total_steps || 0)),
    completed_steps: Math.max(0, Number(source.completed_steps || 0)),
    succeeded_steps: Math.max(0, Number(source.succeeded_steps || 0)),
    skipped_steps: Math.max(0, Number(source.skipped_steps || 0)),
    failed_steps: Math.max(0, Number(source.failed_steps || 0)),
    current_game_id: String(source.current_game_id || ""),
    current_game_title: String(source.current_game_title || ""),
    current_package_id: String(source.current_package_id || ""),
    current_package_label: String(source.current_package_label || ""),
    results: Array.isArray(source.results) ? source.results : [],
    last_result: {
      ...EMPTY_RUNTIME_REPAIR_STATE.last_result,
      ...lastRaw,
      stage: String(lastRaw.stage || ""),
      reason: String(lastRaw.reason || ""),
      message: String(lastRaw.message || ""),
      started_at: Math.max(0, Number(lastRaw.started_at || 0)),
      finished_at: Math.max(0, Number(lastRaw.finished_at || 0)),
      duration_seconds: Math.max(0, Number(lastRaw.duration_seconds || 0)),
      total_games: Math.max(0, Number(lastRaw.total_games || 0)),
      processed_games: Math.max(0, Number(lastRaw.processed_games || 0)),
      total_steps: Math.max(0, Number(lastRaw.total_steps || 0)),
      completed_steps: Math.max(0, Number(lastRaw.completed_steps || 0)),
      succeeded_steps: Math.max(0, Number(lastRaw.succeeded_steps || 0)),
      skipped_steps: Math.max(0, Number(lastRaw.skipped_steps || 0)),
      failed_steps: Math.max(0, Number(lastRaw.failed_steps || 0)),
      results: Array.isArray(lastRaw.results) ? lastRaw.results : [],
    },
  };
}

function normalizePluginReleaseDownloadState(raw: Partial<PluginReleaseDownloadState> | undefined): PluginReleaseDownloadState {
  const source = raw || {};
  return {
    ...EMPTY_PLUGIN_RELEASE_STATE,
    ...source,
    stage: String(source.stage || "idle"),
    message: String(source.message || "未检查"),
    reason: String(source.reason || ""),
    running: Boolean(source.running),
    progress: clampProgress(Number(source.progress || 0)),
    current_version: String(source.current_version || ""),
    latest_version: String(source.latest_version || ""),
    release_name: String(source.release_name || ""),
    published_at: String(source.published_at || ""),
    asset_name: String(source.asset_name || ""),
    has_update: Boolean(source.has_update),
    target_path: String(source.target_path || ""),
    download_url: String(source.download_url || ""),
    html_url: String(source.html_url || ""),
    downloaded_bytes: Math.max(0, Number(source.downloaded_bytes || 0)),
    total_bytes: Math.max(0, Number(source.total_bytes || 0)),
  };
}

function formatBytes(value: number): string {
  let size = Number(value || 0);
  if (!Number.isFinite(size) || size <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function FreedeckLoadingIndicator(props: {
  text?: string;
  size?: number;
  minHeight?: number;
  padding?: string;
}) {
  const size = Math.max(32, Number(props.size || 72));
  const minHeight = Math.max(size, Number(props.minHeight || 120));
  return (
    <div
      className="freedeck-loading-indicator"
      style={{
        width: "100%",
        minHeight: `${minHeight}px`,
        padding: props.padding || "16px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "12px",
      }}
    >
      <SteamSpinner
        background="transparent"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          flex: "0 0 auto",
        }}
      />
      {props.text ? (
        <div
          style={{
            fontSize: "14px",
            lineHeight: 1.45,
            color: "rgba(229,237,245,0.82)",
            fontWeight: 500,
            letterSpacing: "0.02em",
            textAlign: "center",
          }}
        >
          {props.text}
        </div>
      ) : null}
    </div>
  );
}

function formatCatalogSizeLabel(
  item: Pick<CatalogItem, "size_bytes" | "size_text"> | Pick<CloudSaveRestoreVersion, "size_bytes"> & { size_text?: string } | null | undefined,
): string {
  const sizeText = String(item?.size_text || "").trim();
  if (sizeText) return sizeText;
  const sizeBytes = Number(item?.size_bytes || 0);
  return sizeBytes > 0 ? formatBytes(sizeBytes) : "";
}

function cloudSaveStageText(stage: string): string {
  const value = String(stage || "").trim().toLowerCase();
  if (value === "listing") return "拉取版本中";
  if (value === "planning") return "规划中";
  if (value === "ready") return "待确认";
  if (value === "applying") return "恢复中";
  if (value === "scanning") return "扫描中";
  if (value === "packaging") return "打包中";
  if (value === "uploading") return "上传中";
  if (value === "completed") return "已完成";
  if (value === "failed") return "失败";
  return "空闲";
}

function cloudSaveItemStatusText(status: string): string {
  const value = String(status || "").trim().toLowerCase();
  if (value === "uploaded") return "成功";
  if (value === "skipped") return "跳过";
  if (value === "failed") return "失败";
  return value || "-";
}

function cloudSaveItemReasonText(item: CloudSaveUploadItem): string {
  const reason = String(item.reason || "").trim();
  if (!reason) return "";
  const value = reason.toLowerCase();
  let base = reason;
  if (value === "prefix_unresolved") base = "前缀未解析";
  else if (value === "save_path_not_found") base = "未找到存档目录";
  else if (value === "title_id_missing") base = "缺少 Switch Title ID";
  else if (value === "eden_data_root_unresolved") base = "未找到 Eden 存档根目录";
  else if (value === "package_failed") base = "打包失败";
  else if (value === "upload_failed") base = "上传失败";
  else if (value === "unexpected_error") base = "未知错误";

  if (value === "prefix_unresolved") {
    const diag = (item.diagnostics || {}) as Record<string, unknown>;
    const prefix = (diag["prefix_unresolved"] || diag["compat"] || {}) as Record<string, unknown>;
    const sub = String(prefix["reason"] || "").trim();
    if (sub) return `${base}（${sub}）`;
  }
  return base;
}

async function copyToClipboard(text: string): Promise<boolean> {
  const value = String(text || "");
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // ignore
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

type AnyFunction = (...args: unknown[]) => unknown;

interface PatchHandle {
  unpatch: () => void;
}

const UI_PREFS_STORAGE_KEY = "freedeck_ui_prefs_v1";
const EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY = "freedeck_emulator_library_cover_cache_v1";
const EMULATOR_LIBRARY_COVER_CACHE_VERSION = 1;
const EMULATOR_LIBRARY_COVER_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMULATOR_LIBRARY_COVER_CACHE_MAX_ENTRIES = 960;

type UiPrefs = {
  show_playtime_widget: boolean;
  show_freedeck_library_entry: boolean;
};

const uiPrefsState: UiPrefs = {
  show_playtime_widget: true,
  show_freedeck_library_entry: true,
};

const uiPrefsListeners = new Set<() => void>();

function hydrateUiPrefsFromStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const stored = window.localStorage?.getItem(UI_PREFS_STORAGE_KEY);
    if (!stored) return;
    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object") return;
    const map = parsed as Record<string, unknown>;
    if (typeof map.show_playtime_widget !== "undefined") {
      uiPrefsState.show_playtime_widget = Boolean(map.show_playtime_widget);
    }
    if (typeof map.show_freedeck_library_entry !== "undefined") {
      uiPrefsState.show_freedeck_library_entry = Boolean(map.show_freedeck_library_entry);
    }
  } catch {
    // 忽略解析失败，回退默认值。
  }
}

function persistUiPrefsToStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(uiPrefsState));
  } catch {
    // 忽略存储失败。
  }
}

function setUiPrefs(patch: Partial<UiPrefs>, persist: boolean = true): void {
  let changed = false;
  if (typeof patch.show_playtime_widget !== "undefined") {
    const next = Boolean(patch.show_playtime_widget);
    if (next !== uiPrefsState.show_playtime_widget) {
      uiPrefsState.show_playtime_widget = next;
      changed = true;
    }
  }
  if (typeof patch.show_freedeck_library_entry !== "undefined") {
    const next = Boolean(patch.show_freedeck_library_entry);
    if (next !== uiPrefsState.show_freedeck_library_entry) {
      uiPrefsState.show_freedeck_library_entry = next;
      changed = true;
    }
  }
  if (!changed) return;
  if (persist) persistUiPrefsToStorage();
  for (const listener of Array.from(uiPrefsListeners)) {
    try {
      listener();
    } catch {
      // 忽略监听器异常。
    }
  }
}

function setUiPrefsFromSettings(settings: Partial<SettingsState> | null | undefined): void {
  if (!settings || typeof settings !== "object") return;
  const patch: Partial<UiPrefs> = {};
  if (typeof settings.show_playtime_widget !== "undefined") {
    patch.show_playtime_widget = Boolean(settings.show_playtime_widget);
  }
  if (typeof settings.show_freedeck_library_entry !== "undefined") {
    patch.show_freedeck_library_entry = Boolean(settings.show_freedeck_library_entry);
  }
  if (!Object.keys(patch).length) return;
  setUiPrefs(patch, true);
}

function useUiPrefShowPlaytimeWidget(): boolean {
  const [, forceRender] = useState<number>(0);
  useEffect(() => {
    const listener = () => forceRender((prev) => prev + 1);
    uiPrefsListeners.add(listener);
    return () => {
      uiPrefsListeners.delete(listener);
    };
  }, []);
  return Boolean(uiPrefsState.show_playtime_widget);
}

hydrateUiPrefsFromStorage();

const LIBRARY_TIME_CACHE_TTL_MS = 5 * 60 * 1000;
const LIBRARY_TIME_NEGATIVE_CACHE_TTL_MS = 3 * 1000;
const LIBRARY_TIME_RETRY_MS = 3 * 1000;
const LIBRARY_TIME_REFRESH_MS = 2 * 60 * 1000;
const libraryTimeCache = new Map<string, { updatedAt: number; payload: LibraryGameTimeStatsData }>();

interface SteamAppsGameActionApi {
  RegisterForGameActionStart?: (cb: (...args: unknown[]) => void) => { unregister?: () => void };
  RegisterForGameActionEnd?: (cb: (...args: unknown[]) => void) => { unregister?: () => void };
  GetRunningApps?: () => unknown;
  GetRunningAppIDs?: () => unknown;
  GetRunningAppIds?: () => unknown;
  GetRunningAppID?: () => unknown;
  GetRunningAppId?: () => unknown;
}

function parseGameActionAppIdCandidate(value: unknown): number {
  const parseAppIdFromBigInt = (input: bigint): number => {
    if (input === 0n) return 0;
    if (input < 0n) {
      const unsigned = Number(BigInt.asUintN(32, input));
      return unsigned > 0 ? unsigned : 0;
    }
    if (input <= 0xffffffffn) {
      return Number(input) >>> 0;
    }

    // Steam 有时会给出 CGameID（64-bit）。
    // - 低 32 位：AppID(低 24 位) + type(高 8 位)
    // - 高 32 位：modid / shortcut id
    // 对 shortcut(type=2)，真正的「非 Steam AppID」存放在高 32 位。
    const low32 = input & 0xffffffffn;
    const high32 = Number((input >> 32n) & 0xffffffffn) >>> 0;

    const type = Number((low32 >> 24n) & 0xffn);
    if (type === 2 && high32 > 0) return high32;

    const lowVal = Number(low32) >>> 0;
    if (type === 0 && lowVal > 0) return lowVal;

    const appId24 = Number(low32 & 0xffffffn) >>> 0;
    if (appId24 > 0) return appId24;

    if (high32 > 0) return high32;
    return lowVal > 0 ? lowVal : 0;
  };

  if (typeof value === "bigint") {
    return parseAppIdFromBigInt(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const truncated = Math.trunc(value);
    if (!Number.isFinite(truncated) || truncated === 0) return 0;
    if (Number.isSafeInteger(truncated) && Math.abs(truncated) > 0xffffffff) {
      try {
        const parsed = parseAppIdFromBigInt(BigInt(truncated));
        if (parsed > 0) return parsed;
      } catch {
        // ignore
      }
    }
    // Steam 非 Steam shortcut 的 appid 可能是带符号 int32（高位为 1 时会变成负数）。
    // 统一转换为 uint32，确保 start/end 事件能正确映射到 shortcuts.vdf 的 appid_unsigned。
    return truncated >>> 0;
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (/^-?\d+$/.test(text)) {
      try {
        const parsed = parseAppIdFromBigInt(BigInt(text));
        if (parsed > 0) return parsed;
      } catch {
        // ignore and fall back to parseInt
      }
      const parsed = Number.parseInt(text, 10);
      if (!Number.isFinite(parsed) || parsed === 0) return 0;
      return Math.trunc(parsed) >>> 0;
    }
    return 0;
  }
  if (!value || typeof value !== "object") {
    return 0;
  }

  const obj = value as Record<string, unknown>;
  const keys = [
    "app_id",
    "appid",
    "appId",
    "unAppID",
    "nAppID",
    "m_unAppID",
    "m_nAppID",
    "gameid",
    "gameId",
    "game_id",
    "m_ulGameID",
    "m_gameID",
  ];
  for (const key of keys) {
    const parsed = parseGameActionAppIdCandidate(obj[key]);
    if (parsed > 0) return parsed;
  }
  return 0;
}

function resolveGameActionAppId(args: unknown[]): string {
  const ordered = [args[1], args[0], args[2], ...args];
  for (const value of ordered) {
    const parsed = parseGameActionAppIdCandidate(value);
    if (parsed > 0) return String(parsed);
  }
  return "";
}

function parseLibraryRouteAppIdFromLocation(): number {
  if (typeof window === "undefined") return 0;
  const href = String(window.location?.href || "");
  const hash = String(window.location?.hash || "");
  const search = `${href} ${hash}`;
  const match = search.match(/(?:#\/|\/)library\/app\/(-?\d+)/i) || search.match(/\blibrary\/app\/(-?\d+)/i);
  if (!match) return 0;
  return parseGameActionAppIdCandidate(String(match[1] || "").trim());
}

function parseLibraryRouteAppIdFromArgs(args: unknown[]): number {
  const candidates = [...args];
  for (const candidate of candidates) {
    if (typeof candidate === "number" || typeof candidate === "string") {
      const parsed = parseGameActionAppIdCandidate(candidate);
      if (parsed > 0) return parsed;
      continue;
    }
    if (!candidate || typeof candidate !== "object") continue;
    const map = candidate as Record<string, unknown>;
    const match = map.match as Record<string, unknown> | undefined;
    const params = (match?.params as Record<string, unknown> | undefined) ?? (map.params as Record<string, unknown> | undefined);
    const paramAppId = params ? parseGameActionAppIdCandidate(params.appid ?? params.appId ?? params.app_id) : 0;
    if (paramAppId > 0) return paramAppId;
    const routeProps = (map.routeProps as Record<string, unknown> | undefined) ?? (map.route_props as Record<string, unknown> | undefined);
    if (routeProps && typeof routeProps === "object") {
      const routeMatch = (routeProps.match as Record<string, unknown> | undefined) ?? undefined;
      const routeParams =
        (routeMatch?.params as Record<string, unknown> | undefined) ?? (routeProps.params as Record<string, unknown> | undefined);
      const routeParamAppId = routeParams ? parseGameActionAppIdCandidate(routeParams.appid ?? routeParams.appId ?? routeParams.app_id) : 0;
      if (routeParamAppId > 0) return routeParamAppId;
    }
    const direct = parseGameActionAppIdCandidate(map.appid ?? map.appId ?? map.app_id);
    if (direct > 0) return direct;
  }
  return 0;
}

function invalidateLibraryTimeCacheByAppId(appId: string): void {
  const prefix = `${String(appId || "").trim()}::`;
  if (!prefix || prefix === "::") return;
  for (const key of Array.from(libraryTimeCache.keys())) {
    if (key.startsWith(prefix)) {
      libraryTimeCache.delete(key);
    }
  }
}

function resolveSteamAppsGameActionApi(): SteamAppsGameActionApi | null {
  if (typeof window === "undefined") return null;
  const apps = (
    window as unknown as {
      SteamClient?: { Apps?: SteamAppsGameActionApi };
    }
  ).SteamClient?.Apps;
  if (!apps || typeof apps !== "object") return null;
  return apps;
}

const RUNNING_APP_POLL_MS = 3500;

async function callSteamAppsApi(apps: SteamAppsGameActionApi, methodName: string): Promise<unknown> {
  const fn = (apps as unknown as Record<string, unknown>)[methodName];
  if (typeof fn !== "function") return null;
  try {
    const result = (fn as AnyFunction).call(apps);
    if (result && typeof (result as { then?: unknown }).then === "function") {
      return await (result as Promise<unknown>);
    }
    return result;
  } catch {
    return null;
  }
}

function extractRunningAppCandidates(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const map = payload as Record<string, unknown>;
  const keys = ["running_apps", "runningApps", "apps", "appids", "appIds", "app_ids", "rgRunningApps", "running"];
  for (const key of keys) {
    const value = map[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

async function resolveRunningAppIds(apps: SteamAppsGameActionApi): Promise<string[]> {
  const methods = ["GetRunningApps", "GetRunningAppIDs", "GetRunningAppIds", "GetRunningAppID", "GetRunningAppId"];
  let payload: unknown = null;
  for (const method of methods) {
    const next = await callSteamAppsApi(apps, method);
    if (next !== null && typeof next !== "undefined") {
      payload = next;
      break;
    }
  }

  const candidates = extractRunningAppCandidates(payload);
  const resolved: string[] = [];
  for (const value of candidates) {
    const parsed = parseGameActionAppIdCandidate(value);
    if (parsed > 0) resolved.push(String(parsed));
  }
  if (resolved.length === 0) {
    const single = parseGameActionAppIdCandidate(payload);
    if (single > 0) resolved.push(String(single));
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const appId of resolved) {
    if (seen.has(appId)) continue;
    seen.add(appId);
    unique.push(appId);
  }
  return unique;
}

function installGlobalGameActionReporter(): () => void {
  let disposed = false;
  let retryTimer: number | null = null;
  let pollTimer: number | null = null;
  let pollInFlight = false;
  let teardownListener: (() => void) | null = null;

  const activeAppIds = new Set<string>();
  const runningAppIds = new Set<string>();

  const clearRetry = () => {
    if (retryTimer === null) return;
    if (typeof window !== "undefined") {
      window.clearTimeout(retryTimer);
    }
    retryTimer = null;
  };

  const scheduleRetry = () => {
    if (disposed || retryTimer !== null || typeof window === "undefined") return;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      tryInstall();
    }, 1500);
  };

  const clearPoll = () => {
    if (pollTimer === null) return;
    window.clearInterval(pollTimer);
    pollTimer = null;
  };

  const reportAction = (phase: "start" | "end", args: unknown[]) => {
    const appId = resolveGameActionAppId(args);
    if (!appId) return;
    const appIdNum = Number(appId);
    // 仅记录非 Steam shortcut（高位为 1）的启动/退出事件，避免影响正版 Steam 游戏体验。
    if (Number.isFinite(appIdNum) && appIdNum < 0x80000000) return;

    if (phase === "start") {
      if (activeAppIds.has(appId)) return;
      activeAppIds.add(appId);
    } else {
      activeAppIds.delete(appId);
    }

    invalidateLibraryTimeCacheByAppId(appId);
    void recordTianyiGameAction({
      phase,
      app_id: appId,
      action_name: "",
    }).catch(() => {
      // 忽略事件上报失败，避免影响主流程。
    });
  };

  const pollRunningApps = async () => {
    if (disposed || pollInFlight) return;
    pollInFlight = true;
    try {
      const apps = resolveSteamAppsGameActionApi();
      if (!apps) return;
      const currentIds = await resolveRunningAppIds(apps);
      const currentSet = new Set<string>(currentIds);

      for (const appId of currentSet) {
        if (!appId) continue;
        if (runningAppIds.has(appId)) continue;
        runningAppIds.add(appId);
        reportAction("start", [appId]);
      }
      for (const appId of Array.from(runningAppIds)) {
        if (currentSet.has(appId)) continue;
        runningAppIds.delete(appId);
        reportAction("end", [appId]);
      }
    } catch {
      // 忽略轮询异常，避免影响插件主流程。
    } finally {
      pollInFlight = false;
    }
  };

  const syncRunningAppsOnce = () => {
    void pollRunningApps();
  };

  const startPollInterval = () => {
    if (disposed || pollTimer !== null || typeof window === "undefined") return;
    pollTimer = window.setInterval(() => {
      void pollRunningApps();
    }, RUNNING_APP_POLL_MS);
    void pollRunningApps();
  };

  const tryInstall = () => {
    if (disposed) return;

    let apps: SteamAppsGameActionApi | null = null;
    try {
      apps = resolveSteamAppsGameActionApi();
    } catch {
      scheduleRetry();
      return;
    }
    if (!apps) {
      scheduleRetry();
      return;
    }

    if (teardownListener) return;

    const registerStart = apps?.RegisterForGameActionStart;
    const registerEnd = apps?.RegisterForGameActionEnd;
    if (typeof registerStart !== "function" || typeof registerEnd !== "function") {
      startPollInterval();
      scheduleRetry();
      return;
    }

    let startListener: { unregister?: () => void } | undefined;
    let endListener: { unregister?: () => void } | undefined;
    try {
      startListener = registerStart((...args: unknown[]) => {
        reportAction("start", args);
      });
      endListener = registerEnd((...args: unknown[]) => {
        reportAction("end", args);
      });
    } catch {
      startPollInterval();
      scheduleRetry();
      return;
    }

    clearPoll();
    syncRunningAppsOnce();

    teardownListener = () => {
      activeAppIds.clear();
      runningAppIds.clear();
      try {
        startListener?.unregister?.();
      } catch {
        // 忽略反注册异常。
      }
      try {
        endListener?.unregister?.();
      } catch {
        // 忽略反注册异常。
      }
    };
  };

  tryInstall();
  return () => {
    disposed = true;
    clearRetry();
    clearPoll();
    if (teardownListener) {
      teardownListener();
      teardownListener = null;
    }
  };
}

function hasPositiveLibraryTimeSnapshot(payload: LibraryGameTimeStatsData | null | undefined): boolean {
  if (!payload) return false;
  const playtimeSeconds = Number(payload.my_playtime_seconds || 0);
  const lastPlayedAt = Number(payload.last_played_at || 0);
  const cloudSaveLastUploadedAt = Number(payload.cloud_save_last_uploaded_at || 0);
  return (
    Boolean(payload.my_playtime_active) ||
    (Number.isFinite(playtimeSeconds) && playtimeSeconds > 0) ||
    (Number.isFinite(lastPlayedAt) && lastPlayedAt > 0) ||
    (Number.isFinite(cloudSaveLastUploadedAt) && cloudSaveLastUploadedAt > 0)
  );
}

function wrapReactType(node: unknown, prop = "type"): Record<string, unknown> | null {
  if (!node || typeof node !== "object") return null;
  const owner = node as Record<string, unknown>;
  const current = owner[prop];
  if (!current || typeof current !== "object") return null;
  const currentMap = current as Record<string, unknown>;
  if (Boolean(currentMap.__FREDECK_WRAPPED)) return currentMap;
  const wrapped: Record<string, unknown> = { ...currentMap, __FREDECK_WRAPPED: true };
  owner[prop] = wrapped;
  return wrapped;
}

function afterPatch(object: Record<string, unknown>, property: string, handler: (args: unknown[], ret: unknown) => unknown): PatchHandle {
  const original = object[property];
  if (typeof original !== "function") {
    return { unpatch: () => {} };
  }

  const originalFn = original as AnyFunction;
  const patched: AnyFunction = function patchedFunction(this: unknown, ...args: unknown[]) {
    const result = originalFn.apply(this, args);
    const next = handler.call(this, args, result);
    return typeof next === "undefined" ? result : next;
  };

  try {
    Object.assign(patched, originalFn);
  } catch {
    // 忽略函数属性拷贝失败。
  }
  try {
    Object.defineProperty(patched, "toString", {
      value: () => originalFn.toString(),
      configurable: true,
    });
  } catch {
    // 忽略 toString 覆盖失败。
  }

  object[property] = patched;
  return {
    unpatch: () => {
      if (object[property] === patched) {
        object[property] = original;
      }
    },
  };
}

function resolveSpliceTarget(children: unknown): unknown[] | null {
  if (!children || typeof children !== "object") return null;
  const root = children as Record<string, unknown>;
  const part1 = root.props as Record<string, unknown> | undefined;
  const part2 = part1?.children as unknown[];
  if (!Array.isArray(part2) || part2.length < 2) return null;
  const part3 = part2[1] as Record<string, unknown> | undefined;
  const part4 = part3?.props as Record<string, unknown> | undefined;
  const part5 = part4?.children as Record<string, unknown> | undefined;
  const part6 = part5?.props as Record<string, unknown> | undefined;
  const list = part6?.children;
  if (Array.isArray(list)) return list;

  const visited = new Set<object>();
  const queue: unknown[] = [children];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (Array.isArray(current)) {
      if (current.length > 0) {
        const hasOverviewCarrier = current.some((node) => {
          if (!node || typeof node !== "object") return false;
          const nodeProps = (node as Record<string, unknown>).props as Record<string, unknown> | undefined;
          const inner = (nodeProps?.children as Record<string, unknown> | undefined)?.props as Record<string, unknown> | undefined;
          return typeof inner?.overview !== "undefined" || typeof inner?.details !== "undefined";
        });
        if (hasOverviewCarrier) return current;
      }
      for (const item of current) {
        if (item && typeof item === "object") queue.push(item);
      }
      continue;
    }

    const map = current as Record<string, unknown>;
    for (const value of Object.values(map)) {
      if (!value) continue;
      if (typeof value === "object") queue.push(value);
    }
  }

  return null;
}

function findLibraryInsertIndex(nodes: unknown[]): number {
  return nodes.findIndex((child) => {
    if (!child || typeof child !== "object") return false;
    const props = (child as Record<string, unknown>).props as Record<string, unknown> | undefined;
    if (!props) return false;
    const hasFocusFlag = typeof props.childFocusDisabled !== "undefined";
    const hasNavRef = typeof props.navRef !== "undefined";
    const innerProps = (props.children as Record<string, unknown> | undefined)?.props as Record<string, unknown> | undefined;
    const hasDetails = typeof innerProps?.details !== "undefined";
    const hasOverview = typeof innerProps?.overview !== "undefined";
    const hasFastRender = typeof innerProps?.bFastRender !== "undefined";
    return hasFocusFlag && hasNavRef && hasDetails && hasOverview && hasFastRender;
  });
}

function resolveLibraryInsertIndex(nodes: unknown[]): number {
  const exact = findLibraryInsertIndex(nodes);
  if (exact >= 0) return exact;

  const firstNative = nodes.findIndex((child) => {
    if (!child || typeof child !== "object") return false;
    const key = String((child as Record<string, unknown>).key || "");
    return !key.startsWith("freedeck-library-times-");
  });
  if (firstNative >= 0) return Math.min(firstNative + 1, nodes.length);

  return Math.min(1, nodes.length);
}

const LIBRARY_TIME_BLOCK_ID = "freedeck-library-times";

function isLibraryTimeNode(child: unknown): boolean {
  if (!child || typeof child !== "object") return false;
  const key = String((child as Record<string, unknown>).key || "");
  if (key.startsWith("freedeck-library-times-")) return true;
  const typeMap = (child as Record<string, unknown>).type as Record<string, unknown> | undefined;
  const typeName = String(typeMap?.displayName || typeMap?.name || "");
  if (typeName === "LibraryTimeBlock") return true;
  const childProps = (child as Record<string, unknown>).props as Record<string, unknown> | undefined;
  return String(childProps?.id || "") === LIBRARY_TIME_BLOCK_ID;
}

function ensureNodeChildrenArray(node: Record<string, unknown>): unknown[] {
  const props = (node.props as Record<string, unknown> | undefined) || {};
  node.props = props;
  const children = props.children;
  if (Array.isArray(children)) return children;
  if (typeof children === "undefined") {
    const next: unknown[] = [];
    props.children = next;
    return next;
  }
  const next: unknown[] = [children];
  props.children = next;
  return next;
}

function findInReactTreeLike(node: unknown, filter: (value: unknown) => boolean): unknown | null {
  if (!node || typeof node !== "object") return null;
  const visited = new Set<object>();
  const queue: unknown[] = [node];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (filter(current)) return current;

    if (Array.isArray(current)) {
      for (const item of current) {
        if (item && typeof item === "object") queue.push(item);
      }
      continue;
    }

    const map = current as Record<string, unknown>;
    const walkKeys = ["props", "children", "child", "sibling"];
    for (const key of walkKeys) {
      const value = map[key];
      if (value && typeof value === "object") queue.push(value);
    }
    for (const value of Object.values(map)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return null;
}

function resolveStaticClassByKey(key: string): string {
  const root = staticClasses as unknown;
  if (!root || typeof root !== "object") return "";
  const visited = new Set<object>();
  const queue: unknown[] = [root];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (Array.isArray(current)) {
      for (const item of current) {
        if (item && typeof item === "object") queue.push(item);
      }
      continue;
    }

    const map = current as Record<string, unknown>;
    if (typeof map[key] === "string" && String(map[key]).trim()) {
      return String(map[key]).trim();
    }
    for (const value of Object.values(map)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return "";
}

function resolveLibraryOverlayHost(tree: unknown): Record<string, unknown> | null {
  const topCapsuleClass = resolveStaticClassByKey("TopCapsule");
  const headerClass = resolveStaticClassByKey("Header");
  const appDetailsRootClass = resolveStaticClassByKey("AppDetailsRoot");
  const markers = [topCapsuleClass, appDetailsRootClass, headerClass].filter(Boolean);

  const classMatched = findInReactTreeLike(tree, (value) => {
    if (!value || typeof value !== "object") return false;
    const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
    if (!props) return false;
    const className = String(props.className || "");
    const children = props.children;
    if (!className || typeof children === "undefined") return false;
    return markers.some((marker) => className.includes(marker));
  });
  if (classMatched && typeof classMatched === "object") return classMatched as Record<string, unknown>;

  // 回退：命中包含 overview/details 的容器，确保至少能显示。
  const fallback = findInReactTreeLike(tree, (value) => {
    if (!value || typeof value !== "object") return false;
    const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
    if (!props) return false;
    const children = props.children;
    if (!children || typeof children !== "object" || Array.isArray(children)) return false;
    const inner = (children as Record<string, unknown>).props as Record<string, unknown> | undefined;
    return typeof inner?.overview !== "undefined" && typeof inner?.details !== "undefined";
  });
  return fallback && typeof fallback === "object" ? (fallback as Record<string, unknown>) : null;
}

function resolveLibraryPlaySectionHost(tree: unknown): Record<string, unknown> | null {
  if (!tree || typeof tree !== "object") return null;
  const visited = new Set<object>();
  const queue: unknown[] = [tree];
  let best: { node: Record<string, unknown>; score: number } | null = null;

  const containsPlayButton = (node: unknown): boolean => {
    return Boolean(
      findInReactTreeLike(node, (value) => {
        if (!value || typeof value !== "object") return false;
        const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
        const className = String(props?.className || "");
        return className.includes("PlayButton") || className.includes("ActionButton");
      }),
    );
  };

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (Array.isArray(current)) {
      for (const item of current) {
        if (item && typeof item === "object") queue.push(item);
      }
      continue;
    }

    const map = current as Record<string, unknown>;
    const props = map.props as Record<string, unknown> | undefined;
    const className = String(props?.className || "");
    const children = props?.children;
    if (
      className &&
      typeof children !== "undefined" &&
      !className.includes("PlayButton") &&
      !className.includes("ActionButton") &&
      (className.includes("PlaySection") ||
        className.includes("PlayControls") ||
        className.includes("PlayBar") ||
        className.includes("appdetailsplaysection_"))
    ) {
      if (containsPlayButton(map)) {
        let score = 0;
        if (className.includes("PlaySection")) score += 50;
        if (className.includes("PlayControls")) score += 35;
        if (className.includes("PlayBar")) score += 25;
        if (className.includes("appdetailsplaysection_")) score += 20;
        // 优先注入到 PlaySection 的 InnerContainer（布局更稳定、不会被外层裁切导致“看不见”）。
        if (className.includes("InnerContainer")) score += 60;
        const childCount = Array.isArray(children) ? children.length : 1;
        score += Math.min(20, childCount);
        if (!best || score > best.score) {
          best = { node: map, score };
        }
      }
    }

    const walkKeys = ["props", "children", "child", "sibling"];
    for (const key of walkKeys) {
      const value = map[key];
      if (value && typeof value === "object") queue.push(value);
    }
    for (const value of Object.values(map)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }

  return best?.node || null;
}

function resolveLibraryOverviewNode(tree: unknown): Record<string, unknown> | null {
  const hit = findInReactTreeLike(tree, (value) => {
    if (!value || typeof value !== "object") return false;
    const map = value as Record<string, unknown>;
    const appId = parseGameActionAppIdCandidate(map);
    if (!Number.isFinite(appId) || appId <= 0) return false;
    const title =
      String(map.display_name || "").trim() ||
      String(map.name || "").trim() ||
      String(map.app_name || "").trim() ||
      String(map.title || "").trim();
    return Boolean(title);
  });
  if (hit && typeof hit === "object") return hit as Record<string, unknown>;

  const fallback = findInReactTreeLike(tree, (value) => {
    if (!value || typeof value !== "object") return false;
    const map = value as Record<string, unknown>;
    const title =
      String(map.display_name || "").trim() ||
      String(map.name || "").trim() ||
      String(map.app_name || "").trim() ||
      String(map.title || "").trim();
    return Boolean(title);
  });
  return fallback && typeof fallback === "object" ? (fallback as Record<string, unknown>) : null;
}

function resolvePatchHandleUnpatch(handle: unknown): () => void {
  if (handle && typeof handle === "object" && typeof (handle as { unpatch?: unknown }).unpatch === "function") {
    return () => {
      try {
        (handle as { unpatch: () => void }).unpatch();
      } catch {
        // 忽略移除 patch 异常。
      }
    };
  }
  if (typeof handle === "function") {
    return () => {
      try {
        (handle as () => void)();
      } catch {
        // 忽略移除 patch 异常。
      }
    };
  }
  return () => {};
}

function LibraryTimeBlock({
  appId,
  title,
  detailsRef,
}: {
  appId: number;
  title: string;
  detailsRef?: Record<string, unknown> | null;
}) {
  const appIdText = String(Math.max(0, Number(appId || 0)));
  const titleText = String(title || "").trim();
  const hasLookupKey = (appIdText && appIdText !== "0") || Boolean(titleText);
  const showPlaytimeWidget = useUiPrefShowPlaytimeWidget();
  const cacheKey = `${appIdText}::${titleText.toLowerCase()}`;
  const initialCached = (() => {
    const cached = libraryTimeCache.get(cacheKey);
    if (!cached) return null;
    const ttl = hasPositiveLibraryTimeSnapshot(cached.payload) ? LIBRARY_TIME_CACHE_TTL_MS : LIBRARY_TIME_NEGATIVE_CACHE_TTL_MS;
    if (Date.now() - cached.updatedAt > ttl) {
      libraryTimeCache.delete(cacheKey);
      return null;
    }
    return cached.payload;
  })();

  const [data, setData] = useState<LibraryGameTimeStatsData | null>(initialCached);

  useEffect(() => {
    let alive = true;
    let timerId: number | null = null;
    let inFlight = false;

    const clearTimer = () => {
      if (timerId === null) return;
      window.clearTimeout(timerId);
      timerId = null;
    };

    if (!showPlaytimeWidget) {
      setData(null);
      return () => {
        alive = false;
        clearTimer();
      };
    }

    const scheduleNext = (payload: LibraryGameTimeStatsData | null) => {
      if (!alive) return;
      clearTimer();
      if (payload && payload.managed === false) return;
      const waitMs = payload?.my_playtime_active
        ? LIBRARY_TIME_RETRY_MS
        : hasPositiveLibraryTimeSnapshot(payload)
          ? LIBRARY_TIME_REFRESH_MS
          : LIBRARY_TIME_RETRY_MS;
      timerId = window.setTimeout(() => {
        void fetchStats();
      }, waitMs);
    };

    const fetchStats = async () => {
      if (!alive || inFlight) return;
      if (!hasLookupKey) return;
      inFlight = true;
      try {
        const result = await withTimeout(
          getTianyiLibraryGameTimeStats({
            app_id: appIdText === "0" ? "" : appIdText,
            title: titleText,
          }),
          11000,
          "library_time_stats_timeout",
        );
        if (!alive) return;
        if (result.status !== "success") {
          scheduleNext(null);
          return;
        }
        const payload = (result.data || {}) as LibraryGameTimeStatsData;
        libraryTimeCache.set(cacheKey, { updatedAt: Date.now(), payload });
        setData(payload);
        scheduleNext(payload);
      } catch {
        // 忽略库页面时长读取失败，不影响原页面。
        scheduleNext(null);
      } finally {
        inFlight = false;
      }
    };

    if (!hasLookupKey) {
      setData(null);
      return () => {
        alive = false;
        clearTimer();
      };
    }

    const cached = libraryTimeCache.get(cacheKey);
    const cachedTtl = cached
      ? (hasPositiveLibraryTimeSnapshot(cached.payload) ? LIBRARY_TIME_CACHE_TTL_MS : LIBRARY_TIME_NEGATIVE_CACHE_TTL_MS)
      : 0;
    if (cached && Date.now() - cached.updatedAt <= cachedTtl) {
      setData(cached.payload);
      if (cached.payload.managed === false) {
        return () => {
          alive = false;
          clearTimer();
        };
      }
      // 正缓存按周期刷新；空缓存立即重查，避免首次进入库页显示太慢。
      if (hasPositiveLibraryTimeSnapshot(cached.payload)) {
        scheduleNext(cached.payload);
      } else {
        void fetchStats();
      }
      return () => {
        alive = false;
        clearTimer();
      };
    }

    void fetchStats();

    return () => {
      alive = false;
      clearTimer();
    };
  }, [showPlaytimeWidget, appIdText, cacheKey, hasLookupKey, titleText]);

  useEffect(() => {
    if (!detailsRef || typeof detailsRef !== "object") return;
    if (!data || data.managed === false) return;
    const seconds = Number(data.my_playtime_seconds || 0);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    // Steam details 的 nPlaytimeForever 单位为「分钟」，不是小时。
    // 之前写入小时会导致库页面显示成“几分钟”。
    const next = Math.floor(Math.max(0, seconds) / 60);
    const current = Number((detailsRef as { nPlaytimeForever?: unknown }).nPlaytimeForever);
    if (Number.isFinite(current) && Math.abs(current - next) < 0.01) return;
    try {
      (detailsRef as { nPlaytimeForever?: unknown }).nPlaytimeForever = next;
    } catch {
      // 忽略写入 Steam details 失败。
    }
  }, [detailsRef, data]);

  if (!showPlaytimeWidget) return null;
  if (data && data.managed === false) return null;

  const myPlaytime = formatPlaytimeText(data?.my_playtime_seconds || 0, data?.my_playtime_text);
  const lastPlayed = formatLastPlayedText(data?.last_played_at);
  const cloudSaveLastUploaded = formatLastPlayedText(data?.cloud_save_last_uploaded_at);
  const cloudSaveRelative = formatRelativeElapsedText(data?.cloud_save_last_uploaded_at);
  const activeSuffix = data?.my_playtime_active ? "（进行中）" : "";
  const loading = !data;

  return (
    <div
      id={LIBRARY_TIME_BLOCK_ID}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "stretch",
        gap: "10px",
        flex: "0 1 420px",
        minWidth: 0,
        maxWidth: "520px",
        padding: "4px 8px",
        borderRadius: 2,
        background: "rgba(0,0,0,0.20)",
        border: "1px solid rgba(255,255,255,0.10)",
        boxShadow: "none",
        overflow: "hidden",
        pointerEvents: "none",
        color: "rgba(255, 255, 255, 0.92)",
        textShadow: "0 1px 2px rgba(0,0,0,0.65)",
      }}
    >
      <div
        style={{
          minWidth: 0,
          flex: "1 1 0",
          display: "flex",
          flexDirection: "column",
          gap: "2px",
        }}
      >
        <div
          style={{
            fontSize: "13px",
            fontWeight: 700,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {loading ? "已玩：读取中..." : `已玩：${myPlaytime}${activeSuffix}`}
        </div>
        <div
          style={{
            fontSize: "11px",
            opacity: 0.9,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {loading ? "最后运行：读取中..." : `最后运行：${lastPlayed}`}
        </div>
      </div>
      <div
        style={{
          width: "1px",
          flex: "0 0 1px",
          alignSelf: "stretch",
          background: "rgba(255,255,255,0.12)",
        }}
      />
      <div
        style={{
          minWidth: 0,
          flex: "1 1 0",
          display: "flex",
          flexDirection: "column",
          gap: "2px",
        }}
      >
        <div
          style={{
            fontSize: "13px",
            fontWeight: 700,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {loading ? "云存档：读取中..." : `云存档：${cloudSaveLastUploaded}`}
        </div>
        <div
          style={{
            fontSize: "11px",
            opacity: 0.9,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {loading ? "距离上次同步：读取中..." : `距离上次同步：${cloudSaveRelative}`}
        </div>
      </div>
    </div>
  );
}

function installLibraryPlaytimePatch(): () => void {
  const hookApi = routerHook as unknown as {
    addPatch?: (route: string, patcher: (props: unknown) => unknown) => unknown;
  };
  if (typeof hookApi.addPatch !== "function") {
    return () => {};
  }

  const patchHandle = hookApi.addPatch("/library/app/:appid", (props: unknown) => {
    if (!props || typeof props !== "object") return props;
    const propsMap = props as Record<string, unknown>;
    const childNode = propsMap.children as Record<string, unknown> | undefined;
    const childProps = childNode?.props as Record<string, unknown> | undefined;
    if (!childProps) return props;

    const renderFunc = childProps.renderFunc;
    if (typeof renderFunc !== "function") return props;
    if (Boolean((renderFunc as unknown as Record<string, unknown>).__FREDECK_LIBRARY_RENDER_PATCHED)) return props;

    const renderPatch = afterPatch(childProps, "renderFunc", (renderArgs, ret1) => {
      if (!ret1 || typeof ret1 !== "object") return ret1;
      const routeAppId = parseLibraryRouteAppIdFromArgs(renderArgs) || parseLibraryRouteAppIdFromLocation();
      // 仅对非 Steam shortcut（高位为 1）注入组件，避免对正版 Steam 游戏库页面造成闪烁/抽动。
      if (routeAppId > 0 && routeAppId < 0x80000000) return ret1;

      if (!uiPrefsState.show_playtime_widget) return ret1;

      const ret1Map = ret1 as Record<string, unknown>;
      const overviewNode = resolveLibraryOverviewNode(ret1Map);
      const gameTitle = String(
        overviewNode?.display_name || overviewNode?.name || overviewNode?.app_name || overviewNode?.title || "",
      ).trim();
      const appId = routeAppId;
      if (!appId && !gameTitle) return ret1;

      const detailsRef = (() => {
        const inner = (ret1 as unknown as { props?: { children?: { props?: Record<string, unknown> } } }).props?.children?.props;
        const details = inner?.details;
        return details && typeof details === "object" ? (details as Record<string, unknown>) : null;
      })();

      const nextComponent = (
        <LibraryTimeBlock
          key={`freedeck-library-times-${appId || gameTitle}`}
          appId={appId}
          title={gameTitle}
          detailsRef={detailsRef}
        />
      );

      const host = resolveLibraryPlaySectionHost(ret1Map) || resolveLibraryOverlayHost(ret1Map);
      if (!host) return ret1;

      const hostChildren = ensureNodeChildrenArray(host);
      for (let index = hostChildren.length - 1; index >= 0; index -= 1) {
        if (isLibraryTimeNode(hostChildren[index])) {
          hostChildren.splice(index, 1);
        }
      }

      const playButtonIndex = hostChildren.findIndex((child) => {
        return Boolean(
          findInReactTreeLike(child, (value) => {
            if (!value || typeof value !== "object") return false;
            const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
            return String(props?.className || "").includes("PlayButton");
          }),
        );
      });
      const insertIndex = playButtonIndex >= 0 ? Math.min(playButtonIndex + 1, hostChildren.length) : hostChildren.length;
      hostChildren.splice(insertIndex, 0, nextComponent);
      return ret1;
    });

    const patchedRender = childProps.renderFunc as Record<string, unknown>;
    patchedRender.__FREDECK_LIBRARY_RENDER_PATCHED = true;
    patchedRender.__FREDECK_LIBRARY_RENDER_UNPATCH = renderPatch.unpatch;
    return props;
  });

  return resolvePatchHandleUnpatch(patchHandle);
}

function getReactTreeRoot(): unknown | null {
  if (typeof document === "undefined") return null;
  const root = document.getElementById("root");
  if (!root) return null;
  const api = DeckyUiNS as unknown as { getReactRoot?: (element: Element) => unknown };
  if (typeof api.getReactRoot !== "function") return null;
  try {
    return api.getReactRoot(root);
  } catch {
    return null;
  }
}

function resolveDeckyFindInReactTree(): (node: unknown, filter: (value: unknown) => boolean) => unknown | null {
  const api = DeckyUiNS as unknown as { findInReactTree?: (node: unknown, filter: (value: unknown) => boolean) => unknown };
  if (typeof api.findInReactTree === "function") {
    return (node: unknown, filter: (value: unknown) => boolean) => {
      try {
        const found = api.findInReactTree?.(node, filter);
        return found ?? null;
      } catch {
        return null;
      }
    };
  }
  return findInReactTreeLike;
}

function resolveDeckyAfterPatch(): (
  object: Record<string, unknown>,
  property: string,
  handler: (args: unknown[], ret: unknown) => unknown,
) => PatchHandle {
  const api = DeckyUiNS as unknown as {
    afterPatch?: (object: Record<string, unknown>, property: string, handler: (args: unknown[], ret: unknown) => unknown) => PatchHandle;
  };
  if (typeof api.afterPatch === "function") {
    return (object: Record<string, unknown>, property: string, handler: (args: unknown[], ret: unknown) => unknown) => {
      try {
        return api.afterPatch?.call(api, object, property, handler) ?? afterPatch(object, property, handler);
      } catch {
        return afterPatch(object, property, handler);
      }
    };
  }
  return afterPatch;
}

function findInTreeLike(
  node: unknown,
  filter: (value: unknown) => boolean,
  walkable: string[] = ["props", "children"],
): unknown | null {
  if (!node || typeof node !== "object") return null;
  const visited = new Set<object>();
  const queue: unknown[] = [node];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (filter(current)) return current;

    if (Array.isArray(current)) {
      for (const item of current) {
        if (item && typeof item === "object") queue.push(item);
      }
      continue;
    }

    const map = current as Record<string, unknown>;
    for (const key of walkable) {
      const value = map[key];
      if (value && typeof value === "object") queue.push(value);
    }
    for (const value of Object.values(map)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return null;
}

function resolveDeckyFindInTree(): (
  node: unknown,
  filter: (value: unknown) => boolean,
  options?: { walkable?: string[] },
) => unknown | null {
  const api = DeckyUiNS as unknown as {
    findInTree?: (node: unknown, filter: (value: unknown) => boolean, options?: { walkable?: string[] }) => unknown;
  };
  if (typeof api.findInTree === "function") {
    return (node: unknown, filter: (value: unknown) => boolean, options?: { walkable?: string[] }) => {
      try {
        const found = api.findInTree?.(node, filter, options);
        return found ?? null;
      } catch {
        return findInTreeLike(node, filter, options?.walkable || ["props", "children"]);
      }
    };
  }
  return (node: unknown, filter: (value: unknown) => boolean, options?: { walkable?: string[] }) =>
    findInTreeLike(node, filter, options?.walkable || ["props", "children"]);
}

function resolveDeckyFindModuleByExport(): ((filter: (value: unknown) => boolean) => unknown | null) {
  const api = DeckyUiNS as unknown as {
    findModuleByExport?: (filter: (value: unknown) => boolean) => unknown;
  };
  if (typeof api.findModuleByExport === "function") {
    return (filter: (value: unknown) => boolean) => {
      try {
        const found = api.findModuleByExport?.(filter);
        return found ?? null;
      } catch {
        return null;
      }
    };
  }
  return () => null;
}

function resolveDeckyFakeRenderComponent(): (component: unknown) => unknown | null {
  const api = DeckyUiNS as unknown as {
    fakeRenderComponent?: (component: unknown) => unknown;
  };
  if (typeof api.fakeRenderComponent === "function") {
    return (component: unknown) => {
      try {
        const rendered = api.fakeRenderComponent?.(component);
        return rendered ?? null;
      } catch {
        return null;
      }
    };
  }
  return (component: unknown) => {
    if (typeof component !== "function") return null;
    try {
      return (component as AnyFunction)({});
    } catch {
      return null;
    }
  };
}

function getSteamMenuItemIndexes(items: unknown[]): number[] {
  return items.flatMap((item, index) => {
    const map = item as { $$typeof?: unknown; type?: unknown } | null;
    if (!map || typeof map !== "object") return [];
    if (!map.$$typeof) return [];
    if (map.type === "div") return [];
    return [index];
  });
}

function SteamMenuItemWrapper({
  MenuItemComponent,
  label,
  useIconAsProp,
  ...props
}: {
  MenuItemComponent: (p: Record<string, unknown>) => JSX.Element;
  label: string;
  useIconAsProp: boolean;
  [key: string]: unknown;
}) {
  const labelElement = (
    <div style={{ display: "flex", width: "150px", justifyContent: "space-between" }}>
      <div>{label}</div>
    </div>
  );
  const iconNode = <FaCloudDownloadAlt style={{ opacity: 0.92 }} />;
  (props as Record<string, unknown>)[useIconAsProp ? "icon" : "children"] = iconNode;
  return <MenuItemComponent {...(props as Record<string, unknown>)} label={labelElement} />;
}

function isOpeningAppContextMenu(items: unknown): boolean {
  if (!Array.isArray(items) || items.length <= 0) return false;
  return Boolean(
    findInReactTreeLike(items, (value) => {
      if (!value || typeof value !== "object") return false;
      const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
      const onSelected = props?.onSelected;
      const route = String(props?.route || "").trim().toLowerCase();
      const key = String((value as Record<string, unknown>).key || "").trim().toLowerCase();
      if (typeof onSelected === "function") {
        const code = String(onSelected.toString());
        if (code.includes("launchSource") || code.includes("AppProperties") || code.includes("ShowAppProperties")) {
          return true;
        }
      }
      if (key === "properties" || route.includes("properties")) {
        return true;
      }
      const ownerProps = (value as { _owner?: { pendingProps?: Record<string, unknown> } } | null)?._owner?.pendingProps;
      const maybeApp = ownerProps?.app || ownerProps?.overview || props?.app || props?.overview || value;
      return parseGameActionAppIdCandidate(maybeApp) > 0 && (typeof onSelected === "function" || key === "properties");
    }),
  );
}

function resolveSteamGameContextPayload(node: unknown, fallbackAppId = 0): { appId: number; title: string } {
  let appId = Math.max(0, parseGameActionAppIdCandidate(fallbackAppId));
  let title = "";

  const ownerPendingProps = (node as { _owner?: { pendingProps?: Record<string, unknown> } } | null)?._owner?.pendingProps;
  const ownerOverview = (ownerPendingProps?.overview as Record<string, unknown> | undefined) || undefined;
  const ownerApp = (ownerPendingProps?.app as Record<string, unknown> | undefined) || undefined;
  const ownerDetails = (ownerPendingProps?.details as Record<string, unknown> | undefined) || undefined;

  const updateTitleFromMap = (map: Record<string, unknown> | null | undefined) => {
    if (title) return;
    if (!map) return;
    const next =
      String(map.display_name || "").trim() ||
      String(map.name || "").trim() ||
      String(map.app_name || "").trim() ||
      String(map.title || "").trim();
    if (next) title = next;
  };

  const updateAppIdFromValue = (value: unknown) => {
    if (appId > 0) return;
    const next = parseGameActionAppIdCandidate(value);
    if (next > 0) appId = next;
  };

  updateAppIdFromValue(ownerOverview);
  updateAppIdFromValue(ownerApp);
  updateAppIdFromValue(ownerDetails);
  updateTitleFromMap(ownerOverview);
  updateTitleFromMap(ownerApp);
  updateTitleFromMap(ownerDetails);

  if ((!appId || !title) && node) {
    const overviewNode = resolveLibraryOverviewNode(node);
    if (overviewNode) {
      updateAppIdFromValue(overviewNode);
      updateTitleFromMap(overviewNode);
    }
  }

  if ((!appId || !title) && node) {
    const findInTree = resolveDeckyFindInTree();
    const foundApp = findInTree(
      node,
      (value) => {
        if (!value || typeof value !== "object") return false;
        const map = value as Record<string, unknown>;
        return Boolean(parseGameActionAppIdCandidate(map.app || map.overview || map));
      },
      { walkable: ["props", "children"] },
    ) as Record<string, unknown> | null;
    if (foundApp) {
      updateAppIdFromValue(foundApp.app || foundApp.overview || foundApp);
      updateTitleFromMap((foundApp.app as Record<string, unknown> | undefined) || undefined);
      updateTitleFromMap((foundApp.overview as Record<string, unknown> | undefined) || undefined);
      updateTitleFromMap(foundApp);
    }
  }

  return { appId, title: String(title || "").trim() };
}

function resolveSteamGameContextMenuItems(tree: unknown): unknown[] | null {
  const direct = (tree as { props?: { children?: unknown[] } } | null)?.props?.children?.[0];
  if (Array.isArray(direct) && direct.length > 0) return direct;
  const found = findInReactTreeLike(tree, (value) => isOpeningAppContextMenu(value)) as unknown[] | null;
  return Array.isArray(found) && found.length > 0 ? found : null;
}

function isSteamContextMenuItemElement(item: unknown): boolean {
  if (!item || typeof item !== "object") return false;
  const map = item as Record<string, unknown>;
  const props = map.props as Record<string, unknown> | undefined;
  return Boolean(map.$$typeof && props && (typeof props.onSelected === "function" || typeof props.route !== "undefined") && map.type);
}

function handleFreedeckGameContextMenuDupes(items: unknown[]): void {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const key = String((items[index] as { key?: unknown } | null)?.key || "");
    if (key.startsWith("freedeck-game-actions")) {
      items.splice(index, 1);
    }
  }
}

function resolveContextMenuAnchorTarget(input: unknown): EventTarget | undefined {
  if (input && typeof input === "object") return input as EventTarget;
  if (typeof document !== "undefined" && document.activeElement) {
    return document.activeElement;
  }
  return undefined;
}

function suppressContextMenuSelectionEvent(event: unknown): void {
  if (!event || typeof event !== "object") return;
  try {
    (event as { preventDefault?: () => void }).preventDefault?.();
  } catch {
    // ignore
  }
  try {
    (event as { stopPropagation?: () => void }).stopPropagation?.();
  } catch {
    // ignore
  }
  try {
    (event as { stopImmediatePropagation?: () => void }).stopImmediatePropagation?.();
  } catch {
    // ignore
  }
}

function resolveSteamGameContextMenuInstance(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== "object") return null;
  const candidate = (input as { __freedeck_menu_instance?: unknown } | null)?.__freedeck_menu_instance;
  return candidate && typeof candidate === "object" ? (candidate as Record<string, unknown>) : null;
}

function refreshSteamGameContextMenuInstance(instance: Record<string, unknown> | null | undefined): void {
  if (!instance) return;
  try {
    const forceUpdate = (instance as { forceUpdate?: () => void }).forceUpdate;
    if (typeof forceUpdate === "function") {
      forceUpdate.call(instance);
      return;
    }
  } catch {
    // ignore
  }
  try {
    const updater = (instance as { updater?: { enqueueForceUpdate?: (owner: unknown) => void } }).updater;
    if (typeof updater?.enqueueForceUpdate === "function") {
      updater.enqueueForceUpdate(instance);
    }
  } catch {
    // ignore
  }
}

function setSteamGameContextMenuLevel(
  instance: Record<string, unknown> | null | undefined,
  level: SteamGameContextMenuLevel,
  payload: { appId?: number; title?: string },
): void {
  if (!instance) return;
  STEAM_GAME_CONTEXT_MENU_VIEW_STATE.set(instance, {
    level,
    appId: Math.max(0, Number(payload.appId || 0)),
    title: String(payload.title || "").trim(),
  });
  refreshSteamGameContextMenuInstance(instance);
}

function getSteamGameContextMenuLevel(
  instance: Record<string, unknown> | null | undefined,
  payload: { appId?: number; title?: string },
): SteamGameContextMenuLevel {
  if (!instance) return "root";
  const state = STEAM_GAME_CONTEXT_MENU_VIEW_STATE.get(instance);
  if (!state) return "root";
  const appId = Math.max(0, Number(payload.appId || 0));
  const title = String(payload.title || "").trim();
  const sameTarget = state.appId > 0 && appId > 0 ? state.appId === appId : state.title === title;
  if (!sameTarget) {
    STEAM_GAME_CONTEXT_MENU_VIEW_STATE.delete(instance);
    return "root";
  }
  return state.level;
}

async function performFreedeckContextReimport(state: LibraryContextMenuStateData): Promise<void> {
  const gameId = String(state.game_id || "").trim();
  const installPath = String(state.install_path || "").trim();
  const title = String(state.title || gameId || "该游戏").trim();
  if (!gameId && !installPath) {
    toaster.toast({ title: "DeckyStore", body: "缺少重导入目标" });
    return;
  }

  toaster.toast({ title: "DeckyStore", body: `正在重新导入：${title}` });
  const result = await reimportTianyiInstalledGame({
    game_id: gameId,
    install_path: installPath,
  });
  if (result.status !== "success") {
    throw new Error(String(result.message || "重新导入失败"));
  }
  const message = String(result.data?.message || "已重新导入到 Steam").trim();
  toaster.toast({ title: "DeckyStore", body: message });
  if (Boolean(result.data?.needs_restart)) {
    showRestartSteamPrompt({
      id: `steam-reimport:${gameId || installPath}:${Date.now()}`,
      message: `已重新导入「${title}」，重启 Steam 后可立即同步库内条目。`,
    });
  }
}

function showInstalledGameUninstallConfirmDialog(payload: {
  title: string;
  installPath: string;
  onConfirm: (deleteProtonFiles: boolean) => void;
}): void {
  const title = String(payload.title || "该游戏").trim() || "该游戏";
  const installPath = String(payload.installPath || "").trim();
  const Modal = (props: { closeModal?: () => void }) => {
    const [deleteProtonFiles, setDeleteProtonFiles] = useState(false);

    return (
      <ConfirmModal
        strTitle="确认卸载"
        strOKButtonText="确认卸载"
        strCancelButtonText="取消"
        onOK={() => {
          props.closeModal?.();
          payload.onConfirm(deleteProtonFiles);
        }}
        onCancel={() => {
          props.closeModal?.();
        }}
      >
        <>
          <div style={{ fontSize: "13px", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
            {`确定卸载「${title}」吗？\n\n将删除安装目录：\n${installPath}`}
          </div>
          <div style={{ marginTop: "10px" }}>
            <ToggleField
              label="同时删除 Proton 文件"
              description="删除该游戏在 Steam compatdata 中生成的前缀文件"
              checked={deleteProtonFiles}
              onChange={(value: boolean) => setDeleteProtonFiles(Boolean(value))}
            />
          </div>
        </>
      </ConfirmModal>
    );
  };

  showModal(<Modal />);
}

function showFreedeckContextUninstallConfirm(state: LibraryContextMenuStateData): void {
  const gameId = String(state.game_id || "").trim();
  const installPath = String(state.install_path || "").trim();
  const title = String(state.title || gameId || "该游戏").trim();
  if (!installPath) {
    toaster.toast({ title: "DeckyStore", body: "安装路径为空，无法卸载" });
    return;
  }

  showInstalledGameUninstallConfirmDialog({
    title,
    installPath,
    onConfirm: (deleteProtonFiles) => {
      void (async () => {
        try {
          const result = await uninstallTianyiInstalledGame({
            game_id: gameId,
            install_path: installPath,
            delete_files: true,
            delete_proton_files: deleteProtonFiles,
          });
          if (result.status !== "success") {
            throw new Error(result.message || "卸载失败");
          }
          toaster.toast({
            title: "DeckyStore",
            body: result.data?.proton_files_deleted ? `已卸载：${title}（已删除 Proton 文件）` : `已卸载：${title}`,
          });
          const warning = String(result.data?.warning || "").trim();
          if (warning) {
            toaster.toast({ title: "DeckyStore", body: warning });
          }
          const needsRestart = Boolean(result.data?.needs_restart);
          if (needsRestart) {
            showRestartSteamPrompt({
              id: `steam-uninstall:${gameId || installPath}`,
              message: `已卸载「${title}」，重启 Steam 后可立即同步库内条目。`,
            });
          }
        } catch (error) {
          toaster.toast({ title: "DeckyStore", body: String(error) });
        }
      })();
    },
  });
}

function showFreedeckSteamGameActionMenu(anchor: EventTarget | undefined, state: LibraryContextMenuStateData): void {
  let instance: { Hide?: () => void; Show?: () => void } | null = null;
  const close = () => {
    try {
      instance?.Hide?.();
    } catch {
      // ignore
    }
  };

  const title = String(state.title || "Freedeck").trim() || "Freedeck";
  const managed = Boolean(state.managed);
  const canUninstall = managed && Boolean(state.can_uninstall);
  const canReimport = managed && Boolean(state.can_reimport);
  const reimportReason = String(state.reimport_reason || "").trim();

  instance = showContextMenu(
    <Menu label={`Freedeck：${title}`} onCancel={close} cancelText="关闭">
      <MenuItem
        onSelected={() => {
          close();
          Navigation.Navigate("/deckystore/library");
        }}
      >
        打开 DeckyStore 游戏库
      </MenuItem>
      {managed && canUninstall ? (
        <MenuItem
          onSelected={() => {
            close();
            showFreedeckContextUninstallConfirm(state);
          }}
        >
          卸载游戏
        </MenuItem>
      ) : null}
      {managed && canReimport ? (
        <MenuItem
          onSelected={() => {
            close();
            void performFreedeckContextReimport(state).catch((error) => {
              toaster.toast({ title: "DeckyStore", body: String(error) });
            });
          }}
        >
          {state.needs_reimport ? "重新导入到 Steam（推荐）" : "重新导入到 Steam"}
        </MenuItem>
      ) : null}
      {!managed ? (
        <MenuItem
          onSelected={() => {
            close();
            toaster.toast({ title: "DeckyStore", body: String(state.message || "当前游戏不属于 Freedeck 管理对象") });
          }}
        >
          当前游戏不属于 Freedeck 管理对象
        </MenuItem>
      ) : null}
      {managed && state.needs_reimport && reimportReason ? (
        <MenuItem
          onSelected={() => {
            close();
            toaster.toast({ title: "DeckyStore", body: reimportReason });
          }}
        >
          查看导入异常说明
        </MenuItem>
      ) : null}
    </Menu>,
    anchor,
  );
  try {
    instance?.Show?.();
  } catch {
    // ignore
  }
}

async function openFreedeckSteamGameActionMenu(anchor: EventTarget | undefined, payload: { appId?: number; title?: string }): Promise<void> {
  const state = await loadFreedeckSteamGameActionState(payload);
  showFreedeckSteamGameActionMenu(anchor, state);
}

async function loadFreedeckSteamGameActionState(payload: { appId?: number; title?: string }): Promise<LibraryContextMenuStateData> {
  const appId = Math.max(0, Number(payload.appId || 0));
  const title = String(payload.title || "").trim();
  const result = await getTianyiLibraryContextMenuState({
    app_id: appId > 0 ? String(appId) : "",
    title,
  });
  if (result.status !== "success") {
    throw new Error(String(result.message || "读取 Freedeck 游戏状态失败"));
  }
  const state = ((result.data || {}) as LibraryContextMenuStateData) || {};
  if (!state.title && title) {
    state.title = title;
  }
  if (!state.app_id && appId > 0) {
    state.app_id = appId;
  }
  return state;
}

function patchSteamGameContextMenuItems(menuItems: unknown[], contextTree: unknown): void {
  if (!Array.isArray(menuItems) || menuItems.length <= 0) return;
  if (!isOpeningAppContextMenu(menuItems)) return;

  handleFreedeckGameContextMenuDupes(menuItems);

  const basePayload = resolveSteamGameContextPayload(contextTree);
  let updatedPayload = { ...basePayload };
  const parentOverview = menuItems.find(
    (item) =>
      Boolean(
        (item as { _owner?: { pendingProps?: { overview?: { appid?: unknown } } } } | null)?._owner?.pendingProps?.overview?.appid,
      ) &&
      parseGameActionAppIdCandidate(
        (item as { _owner?: { pendingProps?: { overview?: { appid?: unknown } } } } | null)?._owner?.pendingProps?.overview?.appid,
      ) !== updatedPayload.appId,
  ) as { _owner?: { pendingProps?: { overview?: unknown } } } | null;
  if (parentOverview?._owner?.pendingProps?.overview) {
    updatedPayload = resolveSteamGameContextPayload(parentOverview._owner.pendingProps.overview, updatedPayload.appId);
  }
  if (updatedPayload.appId === basePayload.appId || updatedPayload.appId <= 0) {
    const foundApp = resolveDeckyFindInTree()(
      menuItems,
      (value) => Boolean((value as { app?: { appid?: unknown } } | null)?.app?.appid),
      { walkable: ["props", "children"] },
    ) as { app?: { appid?: unknown } } | null;
    if (foundApp?.app?.appid) {
      updatedPayload = {
        ...updatedPayload,
        appId: parseGameActionAppIdCandidate(foundApp.app.appid),
      };
    }
  }

  const payload = {
    appId: updatedPayload.appId,
    title: updatedPayload.title,
  };
  const runWithState = async (
    action: (state: LibraryContextMenuStateData) => void | Promise<void>,
    fallbackMessage: string,
  ) => {
    try {
      const state = await loadFreedeckSteamGameActionState(payload);
      await action(state);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error || fallbackMessage) });
    }
  };
  const newItems: JSX.Element[] = [
    <MenuItem
      key="freedeck-game-actions:uninstall"
      onSelected={() => {
        void runWithState((state) => {
          if (!state.managed || !state.can_uninstall) {
            toaster.toast({ title: "DeckyStore", body: String(state.message || "当前游戏不属于 Freedeck 管理对象") });
            return;
          }
          showFreedeckContextUninstallConfirm(state);
        }, "读取 Freedeck 游戏状态失败");
      }}
    >
      Freedeck 卸载游戏
    </MenuItem>,
    <MenuItem
      key="freedeck-game-actions:reimport"
      onSelected={() => {
        void runWithState(async (state) => {
          if (!state.managed || !state.can_reimport) {
            toaster.toast({ title: "DeckyStore", body: String(state.message || "当前游戏不属于 Freedeck 管理对象") });
            return;
          }
          await performFreedeckContextReimport(state);
        }, "读取 Freedeck 游戏状态失败");
      }}
    >
      Freedeck 重新导入
    </MenuItem>,
  ];

  const propertiesIndex = menuItems.findIndex((item) => {
    return Boolean(
      findInReactTreeLike(item, (value) => {
        if (!value || typeof value !== "object") return false;
        const props = (value as Record<string, unknown>).props as Record<string, unknown> | undefined;
        const onSelected = props?.onSelected;
        if (typeof onSelected === "function" && String(onSelected.toString()).includes("AppProperties")) {
          return true;
        }
        return String((value as Record<string, unknown>).key || "") === "properties";
      }),
    );
  });
  const insertIndex = propertiesIndex >= 0 ? propertiesIndex : menuItems.length;
  menuItems.splice(Math.min(Math.max(0, insertIndex), menuItems.length), 0, ...newItems);
}

function resolveSteamGameLibraryContextMenuComponent(): AnyFunction | null {
  const findModuleByExport = resolveDeckyFindModuleByExport();
  const fakeRenderComponent = resolveDeckyFakeRenderComponent();
  const matchesLibraryContextMenu = (value: unknown) => {
    if (!value || typeof (value as { toString?: unknown }).toString !== "function") return false;
    const code = String((value as { toString: () => string }).toString());
    return (
      code.includes("().LibraryContextMenu") ||
      code.includes(".LibraryContextMenu") ||
      code.includes("LibraryContextMenu")
    );
  };
  const moduleEntry = findModuleByExport(
    (value) => Boolean(matchesLibraryContextMenu(value)),
  ) as Record<string, unknown> | AnyFunction | null;
  if (!moduleEntry || (typeof moduleEntry !== "object" && typeof moduleEntry !== "function")) {
    return null;
  }

  const libraryContextFactory = Object.values(moduleEntry as Record<string, unknown>).find((candidate) => {
    if (typeof candidate !== "function") return false;
    const code = String((candidate as AnyFunction).toString());
    return code.includes("createElement") && code.includes("navigator:");
  });
  if (typeof libraryContextFactory !== "function") {
    return null;
  }

  const rendered = fakeRenderComponent(libraryContextFactory);
  const libraryContextMenu = (rendered as { type?: unknown } | null)?.type;
  return typeof libraryContextMenu === "function" ? (libraryContextMenu as AnyFunction) : null;
}

function probeSteamGameContextMenuPatch(): Record<string, unknown> {
  const api = DeckyUiNS as unknown as {
    afterPatch?: unknown;
    findModuleByExport?: unknown;
    fakeRenderComponent?: unknown;
  };
  const result: Record<string, unknown> = {
    has_after_patch: typeof api.afterPatch === "function",
    has_find_module_by_export: typeof api.findModuleByExport === "function",
    has_fake_render_component: typeof api.fakeRenderComponent === "function",
  };

  const findModuleByExport = resolveDeckyFindModuleByExport();
  const fakeRenderComponent = resolveDeckyFakeRenderComponent();
  const matchesLibraryContextMenu = (value: unknown) => {
    if (!value || typeof (value as { toString?: unknown }).toString !== "function") return false;
    const code = String((value as { toString: () => string }).toString());
    if (code.includes("().LibraryContextMenu")) return "call";
    if (code.includes(".LibraryContextMenu")) return "dot";
    if (code.includes("LibraryContextMenu")) return "generic";
    return "";
  };
  const moduleEntry = findModuleByExport(
    (value) => Boolean(matchesLibraryContextMenu(value)),
  ) as Record<string, unknown> | AnyFunction | null;
  result.module_found = Boolean(moduleEntry && (typeof moduleEntry === "object" || typeof moduleEntry === "function"));
  result.module_type = typeof moduleEntry;
  result.module_match = matchesLibraryContextMenu(moduleEntry);
  if (!moduleEntry || (typeof moduleEntry !== "object" && typeof moduleEntry !== "function")) {
    return result;
  }

  const values = Object.values(moduleEntry as Record<string, unknown>);
  result.module_export_count = values.length;
  const libraryContextFactory = values.find((candidate) => {
    if (typeof candidate !== "function") return false;
    const code = String((candidate as AnyFunction).toString());
    return code.includes("createElement") && code.includes("navigator:");
  }) as AnyFunction | undefined;
  result.factory_found = typeof libraryContextFactory === "function";
  if (typeof libraryContextFactory !== "function") {
    return result;
  }

  const rendered = fakeRenderComponent(libraryContextFactory) as { type?: unknown } | null;
  result.rendered_found = Boolean(rendered && typeof rendered === "object");
  result.library_context_type = typeof rendered?.type;
  return result;
}

function createSteamGameContextMenuPatch(): (() => void) | null {
  const deckyAfterPatch = resolveDeckyAfterPatch();
  const libraryContextMenu = resolveSteamGameLibraryContextMenuComponent();
  if (typeof libraryContextMenu !== "function") return null;
  if (Boolean((libraryContextMenu as any).__FREDECK_GAME_CONTEXT_PATCHED)) {
    return null;
  }
  const patches: {
    outer?: PatchHandle | null;
    inner?: PatchHandle | null;
    render?: PatchHandle | null;
    update?: PatchHandle | null;
  } = { outer: null, inner: null, render: null, update: null };

  patches.outer = deckyAfterPatch(libraryContextMenu.prototype as Record<string, unknown>, "render", (_args, component) => {
    let appId = 0;
    if ((component as { _owner?: unknown } | null)?._owner) {
      appId = parseGameActionAppIdCandidate(
        (component as { _owner?: { pendingProps?: { overview?: unknown } } } | null)?._owner?.pendingProps?.overview,
      );
    } else {
      const foundApp = resolveDeckyFindInTree()(
        (component as { props?: { children?: unknown } } | null)?.props?.children,
        (value) => Boolean((value as { app?: { appid?: unknown } } | null)?.app?.appid),
        { walkable: ["props", "children"] },
      ) as { app?: { appid?: unknown } } | null;
      if (foundApp?.app?.appid) {
        appId = parseGameActionAppIdCandidate(foundApp.app.appid);
      }
    }

    if (!patches.inner && component && typeof component === "object") {
      patches.inner = deckyAfterPatch(component as Record<string, unknown>, "type", (_typeArgs, ret) => {
        const prototype = (ret as { type?: { prototype?: Record<string, unknown> } } | null)?.type?.prototype;
        if (!prototype || typeof prototype !== "object") return ret;
        if (Boolean((prototype as any).__FREDECK_GAME_CONTEXT_PATCHED)) {
          return ret;
        }
        (prototype as any).__FREDECK_GAME_CONTEXT_PATCHED = true;

        patches.render = deckyAfterPatch(prototype, "render", function (this: unknown, _renderArgs, ret2) {
          const menuItems = ((ret2 as { props?: { children?: unknown[] } } | null)?.props?.children?.[0] as unknown[]) || null;
          if (!Array.isArray(menuItems) || !isOpeningAppContextMenu(menuItems)) return ret2;
          try {
            handleFreedeckGameContextMenuDupes(menuItems);
            patchSteamGameContextMenuItems(menuItems, {
              ...(ret2 as Record<string, unknown>),
              appId,
              __freedeck_menu_instance: this,
            });
          } catch {
            return ret2;
          }
          return ret2;
        });

        if (typeof prototype.shouldComponentUpdate === "function") {
          patches.update = deckyAfterPatch(prototype, "shouldComponentUpdate", function (this: unknown, [nextProps], shouldUpdate) {
            try {
              const nextChildren = (nextProps as { children?: unknown[] } | null)?.children;
              if (!Array.isArray(nextChildren) || !isOpeningAppContextMenu(nextChildren)) return shouldUpdate;
              handleFreedeckGameContextMenuDupes(nextChildren);
            } catch {
              return shouldUpdate;
            }
            if (shouldUpdate === true) {
              const nextChildren = (nextProps as { children?: unknown[] } | null)?.children;
              if (Array.isArray(nextChildren)) {
                patchSteamGameContextMenuItems(nextChildren, {
                  ...(nextProps as Record<string, unknown>),
                  appId,
                  __freedeck_menu_instance: this,
                });
              }
            }
            return shouldUpdate;
          });
        }
        return ret;
      });
    } else if (component && typeof component === "object") {
      const children = (component as { props?: { children?: unknown[] } } | null)?.props?.children;
      if (Array.isArray(children) && isOpeningAppContextMenu(children)) {
        patchSteamGameContextMenuItems(children, {
          ...(component as Record<string, unknown>),
          appId,
          __freedeck_menu_instance: component,
        });
      }
    }
    return component;
  });

  (libraryContextMenu as any).__FREDECK_GAME_CONTEXT_PATCHED = true;
  return () => {
    try {
      patches.outer?.unpatch?.();
    } catch {
      // ignore
    }
    try {
      patches.inner?.unpatch?.();
    } catch {
      // ignore
    }
    try {
      patches.render?.unpatch?.();
    } catch {
      // ignore
    }
    try {
      patches.update?.unpatch?.();
    } catch {
      // ignore
    }
    try {
      delete (libraryContextMenu as any).__FREDECK_GAME_CONTEXT_PATCHED;
    } catch {
      // ignore
    }
  };
}

function createSteamMenuLibraryEntryPatch(): (() => void) | null {
  const root = getReactTreeRoot();
  if (!root) return null;

  const findInReactTree = resolveDeckyFindInReactTree();
  const deckyAfterPatch = resolveDeckyAfterPatch();

  const menuNode = findInReactTree(root, (node) => {
    const navId = (node as { memoizedProps?: { navID?: unknown } } | null)?.memoizedProps?.navID;
    return String(navId || "") === "MainNavMenuContainer";
  }) as unknown as { return?: { type?: unknown; alternate?: { type?: unknown } } } | null;

  if (!menuNode || typeof menuNode !== "object" || typeof menuNode.return?.type !== "function") {
    return null;
  }

  const current = menuNode.return.type as AnyFunction;
  if (Boolean((current as any).__FREDECK_STEAM_MENU_PATCHED)) {
    const orig = (current as any).__FREDECK_STEAM_MENU_ORIG as AnyFunction | undefined;
    if (typeof orig === "function") {
      return () => {
        try {
          menuNode.return!.type = orig;
          if (menuNode.return!.alternate) {
            menuNode.return!.alternate.type = menuNode.return!.type;
          }
        } catch {
          // 忽略还原失败。
        }
      };
    }
    return () => {};
  }

  const orig = menuNode.return.type as (props: unknown) => unknown;
  let patchedInnerMenu: unknown = null;

  const menuWrapper: AnyFunction = (props: unknown) => {
    const ret = orig(props) as Record<string, unknown> | null;
    const innerHolder = (ret as unknown as { props?: { children?: { props?: { children?: unknown[] } } } })?.props?.children
      ?.props?.children?.[0] as Record<string, unknown> | undefined;
    if (!innerHolder || typeof innerHolder.type !== "function") {
      return ret;
    }

    if (patchedInnerMenu) {
      innerHolder.type = patchedInnerMenu;
      return ret;
    }

    deckyAfterPatch(innerHolder, "type", (_args, innerRet) => {
      const isMenuItemElt = (e: unknown) => {
        const map = e as { props?: Record<string, unknown>; type?: unknown } | null;
        return Boolean(map?.props?.label && map?.props?.onFocus && map?.props?.route && (map as any)?.type?.toString);
      };
      const menuItems = findInReactTree(innerRet, (node) => Array.isArray(node) && node.some(isMenuItemElt)) as unknown as unknown[] | null;
      if (!Array.isArray(menuItems) || menuItems.length === 0) return innerRet;

      for (let i = menuItems.length - 1; i >= 0; i -= 1) {
        const child = menuItems[i] as { props?: Record<string, unknown> } | null;
        const route = String(child?.props?.route || "");
        if (route === LIBRARY_ROUTE || route.startsWith(`${LIBRARY_ROUTE}?`)) {
          menuItems.splice(i, 1);
        }
      }

      if (!uiPrefsState.show_freedeck_library_entry) {
        return innerRet;
      }

      const itemIndexes = getSteamMenuItemIndexes(menuItems);
      const menuItem = menuItems.find(isMenuItemElt) as any;
      if (!menuItem || !itemIndexes.length) return innerRet;

      const newItem = (
        <SteamMenuItemWrapper
          key="freedeck-library"
          route="/deckystore/library"
          label="DeckyStore 游戏库"
          onFocus={menuItem.props.onFocus}
          useIconAsProp={Boolean(menuItem.props.icon)}
          MenuItemComponent={menuItem.type}
        />
      );

      const libraryIndex = menuItems.findIndex((child) => {
        const route = String((child as any)?.props?.route || "");
        return route.startsWith("/library");
      });
      const insertIndex = libraryIndex >= 0 ? libraryIndex + 1 : itemIndexes[itemIndexes.length - 1] + 1;
      menuItems.splice(Math.min(Math.max(0, insertIndex), menuItems.length), 0, newItem);
      return innerRet;
    });

    patchedInnerMenu = innerHolder.type;
    return ret;
  };

  (menuWrapper as any).__FREDECK_STEAM_MENU_PATCHED = true;
  (menuWrapper as any).__FREDECK_STEAM_MENU_ORIG = orig;

  menuNode.return.type = menuWrapper;
  if (menuNode.return.alternate) {
    menuNode.return.alternate.type = menuNode.return.type;
  }

  return () => {
    try {
      menuNode.return!.type = orig;
      if (menuNode.return!.alternate) {
        menuNode.return!.alternate.type = menuNode.return!.type;
      }
    } catch {
      // 忽略还原失败。
    }
  };
}

function installSteamGameContextMenuEntry(): () => void {
  let disposed = false;
  let timer: number | null = null;
  const unpatchers = new Set<() => void>();
  let lastLogKey = "";
  let lastLogAt = 0;

  const logOnce = (key: string, details?: Record<string, unknown>) => {
    const now = Date.now();
    const normalized = String(key || "unknown");
    if (normalized === lastLogKey && now - lastLogAt < 15_000) return;
    lastLogKey = normalized;
    lastLogAt = now;
    void frontendDebugLog({ message: `steam_game_menu:${normalized}`, details }).catch(() => {});
  };

  const schedule = (nextDelay: number) => {
    if (disposed || typeof window === "undefined") return;
    if (timer !== null) {
      try {
        window.clearTimeout(timer);
      } catch {
        // ignore
      }
      timer = null;
    }
    timer = window.setTimeout(() => {
      timer = null;
      tick();
    }, Math.max(400, Math.round(nextDelay)));
  };

  const tick = () => {
    if (disposed) return;
    try {
      const unpatch = createSteamGameContextMenuPatch();
      if (typeof unpatch === "function") {
        unpatchers.add(unpatch);
        logOnce("patched", probeSteamGameContextMenuPatch());
      } else {
        logOnce("patch_null", probeSteamGameContextMenuPatch());
      }
    } catch (error) {
      logOnce("patch_error", { error: String(error), ...probeSteamGameContextMenuPatch() });
    }
    schedule(2500);
  };

  schedule(300);
  return () => {
    disposed = true;
    if (timer !== null && typeof window !== "undefined") {
      try {
        window.clearTimeout(timer);
      } catch {
        // ignore
      }
      timer = null;
    }
    for (const unpatch of Array.from(unpatchers.values())) {
      try {
        unpatch();
      } catch {
        // ignore
      }
    }
    unpatchers.clear();
  };
}

function installSteamMenuLibraryEntry(): () => void {
  let disposed = false;
  let unpatch: (() => void) | null = null;
  let timer: number | null = null;
  let delayMs = 500;
  let lastLogKey = "";
  let lastLogAt = 0;
  let lastPatched = false;

  const logOnce = (key: string, details?: Record<string, unknown>) => {
    const now = Date.now();
    const normalized = String(key || "unknown");
    if (normalized === lastLogKey && now - lastLogAt < 15_000) return;
    lastLogKey = normalized;
    lastLogAt = now;
    void frontendDebugLog({ message: `steam_menu:${normalized}`, details }).catch(() => {});
  };

  const schedule = (nextDelay: number) => {
    if (disposed || typeof window === "undefined") return;
    if (timer !== null) {
      try {
        window.clearTimeout(timer);
      } catch {
        // 忽略清理失败。
      }
      timer = null;
    }
    timer = window.setTimeout(() => {
      timer = null;
      tick();
    }, Math.max(250, Math.round(nextDelay)));
  };

  const tick = () => {
    if (disposed) return;
    let patched = false;

    try {
      const root = getReactTreeRoot();
      if (!root) {
        patched = false;
        logOnce("no_root");
      } else {
        const findInReactTree = resolveDeckyFindInReactTree();
        const menuNode = findInReactTree(root, (node) => {
          const navId = (node as { memoizedProps?: { navID?: unknown } } | null)?.memoizedProps?.navID;
          return String(navId || "") === "MainNavMenuContainer";
        }) as unknown as { return?: { type?: unknown } } | null;

        const currentType = menuNode?.return?.type;
        if (typeof currentType === "function" && Boolean((currentType as any).__FREDECK_STEAM_MENU_PATCHED)) {
          patched = true;
        } else {
          const patch = createSteamMenuLibraryEntryPatch();
          if (patch) {
            unpatch = patch;
            patched = true;
          } else {
            patched = false;
            logOnce("patch_null");
          }
        }
      }
    } catch (error) {
      patched = false;
      logOnce("patch_error", { error: String(error) });
    }

    if (patched) {
      if (!lastPatched) {
        logOnce("patched");
      }
      lastPatched = true;
      delayMs = 5000;
    } else {
      if (lastPatched) {
        logOnce("lost");
      }
      lastPatched = false;
      delayMs = Math.min(10_000, Math.max(500, Math.round(delayMs * 1.5)));
    }
    schedule(delayMs);
  };

  tick();

  return () => {
    disposed = true;
    if (timer !== null) {
      try {
        window.clearTimeout(timer);
      } catch {
        // 忽略停止定时器失败。
      }
      timer = null;
    }
    if (unpatch) {
      unpatch();
      unpatch = null;
    }
  };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

async function pickFolder(startPath: string): Promise<string> {
  const base = String(startPath || "/home/deck").trim() || "/home/deck";
  const result = await openFilePicker(FileSelectionType.FOLDER, base, false, true);
  return String(result?.realpath || result?.path || "").trim();
}

async function pickLocalFile(startPath: string): Promise<string> {
  const base = String(startPath || "/home/deck").trim() || "/home/deck";
  const result = await openFilePicker(FileSelectionType.FILE, base, false, true);
  return String(result?.realpath || result?.path || "").trim();
}

function isTaskAlreadyInstalled(task: TaskItem): boolean {
  const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
  if (Boolean(task.steam_needs_restart)) return false;
  if (isTaskInstallReady(task) && steamStatus !== "needs_exe" && steamStatus !== "failed") return true;
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  if (downloadStatus === "complete" && String(task.installed_path || "").trim() && steamStatus !== "needs_exe" && steamStatus !== "failed") return true;
  return false;
}

function isTaskPendingSteamRestart(task: TaskItem): boolean {
  const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
  return Boolean(task.steam_needs_restart) && isTaskInstallReady(task) && steamStatus === "done";
}

function getTaskUpdatedAtSec(task: Partial<TaskItem> | null | undefined): number {
  const updatedAtSec = Number(task?.updated_at || 0);
  return Number.isFinite(updatedAtSec) && updatedAtSec > 0 ? Math.floor(updatedAtSec) : 0;
}

function buildSteamRestartTaskEventKey(task: Partial<TaskItem> | null | undefined): string {
  const taskId = String(task?.task_id || "").trim();
  if (!taskId) return "";
  const updatedAtSec = getTaskUpdatedAtSec(task);
  return updatedAtSec > 0 ? `steam-import:${taskId}:${updatedAtSec}` : `steam-import:${taskId}`;
}

function isTaskActive(task: TaskItem): boolean {
  const status = String(task.status || "").trim().toLowerCase();
  if (isTaskInstallInFlight(task)) return true;
  if (!status) return false;
  return !["complete", "error", "removed"].includes(status);
}

function countActiveTasks(tasks: TaskItem[]): number {
  let count = 0;
  for (const task of tasks || []) {
    if (isTaskActive(task)) count += 1;
  }
  return count;
}

function shouldHideTaskFromPanel(task: TaskItem, installedGameIds: Set<string>): boolean {
  const steamNeedsExe = String(task.steam_import_status || "").trim().toLowerCase() === "needs_exe";
  if (steamNeedsExe) return false;
  if (isTaskPendingSteamRestart(task)) return true;
  if (isTaskActive(task)) return false;
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  if (downloadStatus === "removed") return true;
  if (isTaskAlreadyInstalled(task)) return true;

  const gameId = String(task.game_id || "").trim();
  if (!gameId || !installedGameIds.has(gameId)) return false;
  return downloadStatus === "complete" || isTaskInstallReady(task);
}

function taskPanelSortWeight(task: TaskItem): number {
  const downloadStatus = String(task.status || "").trim().toLowerCase();
  if (isTaskActive(task)) return 0;
  if (Boolean(task.steam_needs_restart)) return 1;
  if (isTaskFailed(task) || isTaskClearable(task)) return 1;
  if (downloadStatus === "complete") return 2;
  return 3;
}

function resolvePanelPollMode(state: PanelState): PanelPollMode {
  const visible = !document.hidden;
  if (!visible) return PANEL_POLL_MODE_BACKGROUND;
  return countActiveTasks(state.tasks || []) > 0 ? PANEL_POLL_MODE_ACTIVE : PANEL_POLL_MODE_IDLE;
}

function pollIntervalByMode(mode: PanelPollMode): number {
  if (mode === PANEL_POLL_MODE_ACTIVE) return PANEL_ACTIVE_POLL_MS;
  if (mode === PANEL_POLL_MODE_BACKGROUND) return PANEL_BACKGROUND_POLL_MS;
  return PANEL_IDLE_POLL_MS;
}

function LegacyLibraryPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [url, setUrl] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const keyboardModalBusyRef = useRef<boolean>(false);

  const resolveSteamClient = useCallback(() => {
    const host = window as unknown as { SteamClient?: unknown; top?: unknown; parent?: unknown };
    const direct = host.SteamClient;
    if (direct) return direct;
    try {
      const top = host.top as unknown as { SteamClient?: unknown } | null;
      if (top?.SteamClient) return top.SteamClient;
    } catch {
      // ignore
    }
    try {
      const parent = host.parent as unknown as { SteamClient?: unknown } | null;
      if (parent?.SteamClient) return parent.SteamClient;
    } catch {
      // ignore
    }
    return null;
  }, []);

  const getKeyboardApiSnapshot = useCallback(() => {
    const steamClient = resolveSteamClient() as
      | {
          Input?: Record<string, unknown>;
          System?: Record<string, unknown>;
        }
      | null;
    const activeWindow = (window as unknown as { SteamUIStore?: any })?.SteamUIStore?.ActiveWindowInstance || null;
    const manager = activeWindow?.VirtualKeyboardManager || null;
    const safeKeys = (value: unknown): string[] => {
      if (!value || (typeof value !== "object" && typeof value !== "function")) return [];
      try {
        return Object.keys(value as Record<string, unknown>).slice(0, 40);
      } catch {
        return [];
      }
    };
    return {
      has_steam_client: Boolean(steamClient),
      input_keys: safeKeys(steamClient?.Input),
      system_keys: safeKeys(steamClient?.System),
      active_window_keys: safeKeys(activeWindow),
      vk_manager_keys: safeKeys(manager),
      has_browser_window: Boolean(activeWindow?.BrowserWindow),
      has_vk_manager: Boolean(manager),
      manager_show: Boolean(manager && typeof manager.SetVirtualKeyboardVisible === "function"),
      manager_show_alt: Boolean(manager && typeof manager.SetVirtualKeyboardVisible_ === "function"),
      manager_hide: Boolean(manager && typeof manager.SetVirtualKeyboardHidden === "function"),
      manager_hide_alt: Boolean(manager && typeof manager.SetVirtualKeyboardHidden_ === "function"),
    };
  }, [resolveSteamClient]);

  const showVirtualKeyboard = useCallback((): void => {
    try {
      const steamClient = resolveSteamClient() as
        | {
            Input?: {
              ShowVirtualKeyboard?: () => void;
              ShowKeyboard?: () => void;
            };
            System?: {
              ShowVirtualKeyboard?: () => void;
              ShowKeyboard?: () => void;
            };
          }
        | null;

      let invoked = false;
      try {
        if (steamClient?.Input?.ShowVirtualKeyboard) {
          steamClient.Input.ShowVirtualKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.Input?.ShowKeyboard) {
          steamClient.Input.ShowKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.System?.ShowVirtualKeyboard) {
          steamClient.System.ShowVirtualKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.System?.ShowKeyboard) {
          steamClient.System.ShowKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }

      try {
        const manager = (window as unknown as { SteamUIStore?: any })?.SteamUIStore?.ActiveWindowInstance?.VirtualKeyboardManager;
        if (manager && typeof manager.SetVirtualKeyboardVisible === "function") {
          manager.SetVirtualKeyboardVisible();
          invoked = true;
        }
        if (manager && typeof manager.SetVirtualKeyboardVisible_ === "function") {
          manager.SetVirtualKeyboardVisible_();
          invoked = true;
        }
      } catch {
        // ignore
      }

      if (!invoked) {
        frontendDebugLog({
          message: "keyboard:show_unavailable",
          details: {
            ...getKeyboardApiSnapshot(),
            input_show_vk: Boolean(steamClient?.Input?.ShowVirtualKeyboard),
            input_show_kb: Boolean(steamClient?.Input?.ShowKeyboard),
            system_show_vk: Boolean(steamClient?.System?.ShowVirtualKeyboard),
            system_show_kb: Boolean(steamClient?.System?.ShowKeyboard),
          },
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }, [getKeyboardApiSnapshot, resolveSteamClient]);

  const hideVirtualKeyboard = useCallback((): void => {
    try {
      const steamClient = resolveSteamClient() as
        | {
            Input?: { HideVirtualKeyboard?: () => void; HideKeyboard?: () => void };
            System?: { HideVirtualKeyboard?: () => void; HideKeyboard?: () => void };
          }
        | null;

      let invoked = false;
      try {
        if (steamClient?.Input?.HideVirtualKeyboard) {
          steamClient.Input.HideVirtualKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.Input?.HideKeyboard) {
          steamClient.Input.HideKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.System?.HideVirtualKeyboard) {
          steamClient.System.HideVirtualKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }
      try {
        if (steamClient?.System?.HideKeyboard) {
          steamClient.System.HideKeyboard();
          invoked = true;
        }
      } catch {
        // ignore
      }

      try {
        const manager = (window as unknown as { SteamUIStore?: any })?.SteamUIStore?.ActiveWindowInstance?.VirtualKeyboardManager;
        if (manager && typeof manager.SetVirtualKeyboardHidden === "function") {
          manager.SetVirtualKeyboardHidden();
          invoked = true;
        }
        if (manager && typeof manager.SetVirtualKeyboardHidden_ === "function") {
          manager.SetVirtualKeyboardHidden_();
          invoked = true;
        }
      } catch {
        // ignore
      }

      if (!invoked) {
        frontendDebugLog({
          message: "keyboard:hide_unavailable",
          details: {
            ...getKeyboardApiSnapshot(),
            input_hide_vk: Boolean(steamClient?.Input?.HideVirtualKeyboard),
            input_hide_kb: Boolean(steamClient?.Input?.HideKeyboard),
            system_hide_vk: Boolean(steamClient?.System?.HideVirtualKeyboard),
            system_hide_kb: Boolean(steamClient?.System?.HideKeyboard),
          },
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }, [getKeyboardApiSnapshot, resolveSteamClient]);

  const searchKeyboardAd = useMemo(() => {
    try {
      const origin = new URL(String(url || "")).origin;
      if (!origin) return null;
      return {
        href: "https://www.wanjiadongli.com/?channelCode=LoqXxij1MQ",
        image: `${origin}/tianyi/library/assets/mmexport1772622882590.jpg`,
      };
    } catch {
      return null;
    }
  }, [url]);

  const promptKeyboardInput = useCallback(
    (options: { title: string; placeholder?: string; value: string; password?: boolean; field?: string }): Promise<string | null> => {
      return new Promise((resolve) => {
        let settled = false;
        let closeReason: "pending" | "ok" | "cancel" = "pending";
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        const Modal = (props: { closeModal?: () => void }) => {
          const [value, setValue] = useState<string>(String(options.value || ""));
          const title = String(options.title || "").trim() || "输入";
          const placeholder = String(options.placeholder || "").trim();
          const showSearchAd = String(options.field || "").trim().toLowerCase() === "search" && Boolean(searchKeyboardAd);

          useEffect(() => {
            frontendDebugLog({
              message: "keyboard:prompt_modal_open",
              details: {
                title,
                placeholder,
                password: Boolean(options.password),
                ...getKeyboardApiSnapshot(),
              },
            }).catch(() => {});
            const timers = [60, 180, 360, 720].map((delay) => window.setTimeout(() => showVirtualKeyboard(), delay));
            return () => {
              for (const timer of timers) {
                window.clearTimeout(timer);
              }
              hideVirtualKeyboard();
              frontendDebugLog({
                message: "keyboard:prompt_modal_close",
                details: {
                  title,
                  ...getKeyboardApiSnapshot(),
                },
              }).catch(() => {});
            };
          }, [hideVirtualKeyboard, placeholder, showVirtualKeyboard, title]);

          return (
            <ConfirmModal
              strTitle={title}
              strOKButtonText="确定"
              strCancelButtonText="取消"
              onOK={() => {
                closeReason = "ok";
                finish(value);
                props.closeModal?.();
              }}
              onCancel={() => {
                closeReason = "cancel";
                finish(null);
                props.closeModal?.();
              }}
            >
              <>
                <TextField
                  value={value}
                  description={placeholder || undefined}
                  bIsPassword={Boolean(options.password)}
                  focusOnMount={true}
                  onChange={(event) => setValue(getTextFieldValue(event))}
                  onFocus={() => {
                    frontendDebugLog({
                      message: "keyboard:textfield_focus",
                      details: {
                        title,
                        ...getKeyboardApiSnapshot(),
                      },
                    }).catch(() => {});
                    showVirtualKeyboard();
                  }}
                />
                {showSearchAd ? (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(String(searchKeyboardAd?.href || ""))}
                    style={{
                      marginTop: "14px",
                      width: "100%",
                      border: "0",
                      borderRadius: "14px",
                      overflow: "hidden",
                      padding: "0",
                      background: "rgba(255,255,255,0.04)",
                      cursor: "pointer",
                    }}
                  >
                    <img
                      src={String(searchKeyboardAd?.image || "")}
                      alt="广告图片"
                      style={{ width: "100%", height: "92px", display: "block", objectFit: "cover", opacity: 0.92 }}
                    />
                  </button>
                ) : null}
              </>
            </ConfirmModal>
          );
        };

        showModal(<Modal />, undefined, {
          strTitle: "Freedeck",
          bNeverPopOut: true,
          fnOnClose: () => {
            if (closeReason !== "pending") return;
            finish(null);
          },
        });
      });
    },
    [getKeyboardApiSnapshot, hideVirtualKeyboard, searchKeyboardAd, showVirtualKeyboard],
  );

  useEffect(() => {
    let alive = true;
    frontendDebugLog({
      message: "library_page:mounted",
      details: {
        href: String(window.location?.href || ""),
        search: String(window.location?.search || ""),
        hash: String(window.location?.hash || ""),
      },
    }).catch(() => {});
    try {
      Router.CloseSideMenus?.();
    } catch {
      // 忽略关闭侧边菜单失败。
    }

    (async () => {
      try {
        const result = await getTianyiLibraryUrl();
        if (!alive) return;
        if (result.status !== "success") {
          throw new Error(describeOpenError(result, "获取游戏列表地址失败"));
        }
        const baseUrl = result.url || result.data?.url || "";
        if (!baseUrl) throw new Error("游戏列表地址为空");
        let mode: "full" | "search" = "full";
        try {
          const rawMode = (() => {
            const fromSearch = (() => {
              try {
                const params = new URLSearchParams(String(window.location?.search || ""));
                return String(params.get("mode") || "").trim();
              } catch {
                return "";
              }
            })();
            if (fromSearch) return fromSearch;

            try {
              const hash = String(window.location?.hash || "");
              const queryIndex = hash.indexOf("?");
              if (queryIndex < 0) return "";
              const params = new URLSearchParams(hash.slice(queryIndex + 1));
              return String(params.get("mode") || "").trim();
            } catch {
              return "";
            }
          })();

          const normalized = rawMode.trim().toLowerCase();
          if (normalized === "search") mode = "search";
        } catch {
          mode = "full";
        }
        setUrl(withQuery(baseUrl, { ts: Date.now(), mode }));
      } catch (error) {
        setErrorMessage(String(error));
        setUrl("");
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
      frontendDebugLog({
        message: "library_page:unmounted",
        details: {
          href: String(window.location?.href || ""),
        },
      }).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!url) return;
    const iframeOrigin = (() => {
      try {
        return new URL(String(url || "")).origin;
      } catch {
        return "";
      }
    })();
    const handler = (event: MessageEvent) => {
      const data = event?.data as unknown as Record<string, unknown>;
      if (!data || typeof data !== "object") return;
      if (iframeOrigin) {
        const origin = String((event as unknown as { origin?: unknown }).origin || "").trim();
        if (origin && origin !== "null" && origin !== iframeOrigin) return;
      }
      const iframeWindow = iframeRef.current?.contentWindow;
      const source = event.source as
        | (Window & {
            postMessage?: (message: unknown, targetOrigin?: string, transfer?: Transferable[]) => void;
          })
        | null;
      const responseTarget =
        source && typeof source.postMessage === "function"
          ? source
          : iframeWindow && typeof iframeWindow.postMessage === "function"
            ? iframeWindow
            : null;
      const messageType = String(data.type || "").trim();
      if (messageType === "freedeck:debug:log") {
        const message = String((data as unknown as { message?: unknown }).message || "").trim();
        const details = (data as unknown as { details?: unknown }).details;
        if (message) {
          frontendDebugLog({ message, details }).catch(() => {});
        }
        return;
      }
      if (messageType === "freedeck:keyboard:show") {
        frontendDebugLog({
          message: "keyboard:show_request_received",
          details: {
            origin: String((event as unknown as { origin?: unknown }).origin || ""),
            has_iframe_window: Boolean(iframeWindow),
            has_response_target: Boolean(responseTarget),
            source_is_iframe: Boolean(source && iframeWindow && source === iframeWindow),
            ...getKeyboardApiSnapshot(),
          },
        }).catch(() => {});
        showVirtualKeyboard();
        window.setTimeout(() => showVirtualKeyboard(), 120);
        window.setTimeout(() => showVirtualKeyboard(), 360);
        return;
      }
      if (messageType !== "freedeck:keyboard:request") return;

      const responseOrigin = iframeOrigin || "*";

      const requestId = String(data.requestId || "").trim();
      if (!requestId) return;

      const originalValue = String(data.value || "");
      if (!responseTarget) {
        frontendDebugLog({
          message: "keyboard:request_no_target",
          details: {
            requestId,
            title: String(data.title || ""),
            field: String(data.field || ""),
            origin: String((event as unknown as { origin?: unknown }).origin || ""),
            has_iframe_window: Boolean(iframeWindow),
            ...getKeyboardApiSnapshot(),
          },
        }).catch(() => {});
        return;
      }
      if (keyboardModalBusyRef.current) {
        frontendDebugLog({
          message: "keyboard:request_busy",
          details: {
            requestId,
            title: String(data.title || ""),
            field: String(data.field || ""),
          },
        }).catch(() => {});
        try {
          responseTarget.postMessage(
            { type: "freedeck:keyboard:response", requestId, ok: false, value: originalValue, reason: "busy" },
            responseOrigin,
          );
        } catch {
          // ignore
        }
        return;
      }

      keyboardModalBusyRef.current = true;
      void (async () => {
        try {
          const title = String(data.title || "").trim() || "输入";
          const placeholder = String(data.placeholder || "");
          const password = Boolean(data.password);
          const field = String(data.field || "");

          frontendDebugLog({
            message: "keyboard:request_received",
            details: {
              requestId,
              title,
              field,
              password,
              origin: String((event as unknown as { origin?: unknown }).origin || ""),
              ...getKeyboardApiSnapshot(),
            },
          }).catch(() => {});

          const next = await promptKeyboardInput({
            title,
            placeholder,
            value: originalValue,
            password,
            field,
          });

          const ok = next !== null;
          const value = ok ? String(next) : originalValue;
          frontendDebugLog({
            message: "keyboard:request_prompt_result",
            details: {
              requestId,
              title,
              field,
              ok,
              value_length: value.length,
            },
          }).catch(() => {});
          responseTarget.postMessage(
            { type: "freedeck:keyboard:response", requestId, ok, value, reason: ok ? "ok" : "cancel" },
            responseOrigin,
          );
        } catch (error) {
          frontendDebugLog({
            message: "keyboard:request_prompt_error",
            details: {
              requestId,
              error: String(error),
              ...getKeyboardApiSnapshot(),
            },
          }).catch(() => {});
          try {
            responseTarget.postMessage(
              { type: "freedeck:keyboard:response", requestId, ok: false, value: originalValue, reason: "error" },
              responseOrigin,
            );
          } catch {
            // ignore
          }
        } finally {
          keyboardModalBusyRef.current = false;
        }
      })();
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [getKeyboardApiSnapshot, promptKeyboardInput, showVirtualKeyboard, url]);

  useEffect(() => {
    let alive = true;
    let timer = 0;

    const poll = async () => {
      if (!alive) return;
      try {
        if (keyboardModalBusyRef.current) return;
        const result = await pollTianyiKeyboardBridgeRequest();
        if (result.status !== "success") return;
        const request = (result.data?.request || null) as KeyboardBridgeRequest | null;
        const requestId = String(request?.request_id || "").trim();
        if (!requestId) return;

        keyboardModalBusyRef.current = true;
        const title = String(request?.title || "").trim() || "输入";
        const placeholder = String(request?.placeholder || "");
        const originalValue = String(request?.value || "");
        const password = Boolean(request?.password);
        const field = String(request?.field || "");

        try {
          frontendDebugLog({
            message: "keyboard:http_request_received",
            details: {
              requestId,
              title,
              field,
              password,
              ...getKeyboardApiSnapshot(),
            },
          }).catch(() => {});

          const next = await promptKeyboardInput({
            title,
            placeholder,
            value: originalValue,
            password,
            field,
          });

          const ok = next !== null;
          const value = ok ? String(next) : originalValue;
          frontendDebugLog({
            message: "keyboard:http_request_prompt_result",
            details: {
              requestId,
              title,
              field,
              ok,
              value_length: value.length,
            },
          }).catch(() => {});
          await resolveTianyiKeyboardBridgeRequest({
            request_id: requestId,
            ok,
            value,
            reason: ok ? "ok" : "cancel",
          });
        } catch (error) {
          frontendDebugLog({
            message: "keyboard:http_request_prompt_error",
            details: {
              requestId,
              error: String(error),
              ...getKeyboardApiSnapshot(),
            },
          }).catch(() => {});
          try {
            await resolveTianyiKeyboardBridgeRequest({
              request_id: requestId,
              ok: false,
              value: originalValue,
              reason: "error",
            });
          } catch {
            // ignore
          }
        } finally {
          keyboardModalBusyRef.current = false;
        }
      } catch {
        // ignore
      } finally {
        if (alive) timer = window.setTimeout(poll, 240);
      }
    };

    timer = window.setTimeout(poll, 240);
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [getKeyboardApiSnapshot, promptKeyboardInput]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        {loading ? (
          <FreedeckLoadingIndicator text="加载中..." minHeight={220} />
        ) : url ? (
          <iframe ref={iframeRef} src={url} style={{ width: "100%", height: "100%", border: "0" }} />
        ) : (
          <div style={{ padding: "12px 16px" }}>加载失败：{errorMessage || "-"}</div>
        )}
      </div>
    </div>
  );
}

type NativeLibraryKind =
  | "library"
  | "resource_pool"
  | "installed"
  | "switch"
  | "ps1"
  | "ps2"
  | "ps3"
  | "psp"
  | "3ds"
  | "gba"
  | "nds"
  | "fc"
  | "md"
  | "arcade"
  | "later"
  | "collections";
type EmulatorLibraryKind = Exclude<NativeLibraryKind, "library" | "resource_pool" | "installed" | "later" | "collections">;
type LibraryRouteMode = "full" | "search";
type LibrarySortMode = "default" | "relevance" | "title" | "size_desc" | "size_asc" | "platform";

interface CatalogGroup extends CatalogItem {
  group_key: string;
  variants: CatalogItem[];
  variant_count: number;
  disc_count?: number;
  related_game_ids?: string[];
}

const NATIVE_LIBRARY_PAGE_SIZE = LIBRARY_GRID_COLUMNS * 6;
const NATIVE_LIBRARY_VISIBLE_MODE_ORDER: NativeLibraryKind[] = ["library", "collections", "resource_pool", "later"];
const EMULATOR_LIBRARY_MODE_ORDER: EmulatorLibraryKind[] = ["switch", "ps1", "ps2", "ps3", "psp", "3ds", "gba", "nds", "fc", "md"];
const NATIVE_LIBRARY_MODE_META: Record<
  NativeLibraryKind,
  {
    title: string;
    category: string;
    platformLabel: string;
    placeholderStart: string;
    placeholderEnd: string;
  }
> = {
  library: {
    title: "PC 游戏",
    category: "游戏",
    platformLabel: "PC",
    placeholderStart: "#22314a",
    placeholderEnd: "#111827",
  },
  resource_pool: {
    title: "资源池",
    category: "资源池",
    platformLabel: "资源池",
    placeholderStart: "#4f7f52",
    placeholderEnd: "#152417",
  },
  installed: {
    title: "已安装",
    category: "已安装",
    platformLabel: "已安装",
    placeholderStart: "#2b6b62",
    placeholderEnd: "#102722",
  },
  collections: {
    title: "模拟器游戏",
    category: "模拟器游戏",
    platformLabel: "模拟器游戏",
    placeholderStart: "#f59e0b",
    placeholderEnd: "#6b2115",
  },
  switch: {
    title: "Switch 游戏",
    category: "Switch",
    platformLabel: "Switch",
    placeholderStart: "#d92532",
    placeholderEnd: "#6b0009",
  },
  ps1: {
    title: "PS1 游戏",
    category: "PS1",
    platformLabel: "PS1",
    placeholderStart: "#4d5dff",
    placeholderEnd: "#161b4f",
  },
  ps2: {
    title: "PS2 游戏",
    category: "PS2",
    platformLabel: "PS2",
    placeholderStart: "#3c6df0",
    placeholderEnd: "#0f214f",
  },
  ps3: {
    title: "PS3 游戏",
    category: "PS3",
    platformLabel: "PS3",
    placeholderStart: "#8a46d7",
    placeholderEnd: "#241146",
  },
  psp: {
    title: "PSP 游戏",
    category: "PSP",
    platformLabel: "PSP",
    placeholderStart: "#d07a16",
    placeholderEnd: "#4a2200",
  },
  "3ds": {
    title: "3DS 游戏",
    category: "3DS",
    platformLabel: "3DS",
    placeholderStart: "#c96b2f",
    placeholderEnd: "#3a1d13",
  },
  gba: {
    title: "GBA 游戏",
    category: "GBA",
    platformLabel: "GBA",
    placeholderStart: "#6b8f2f",
    placeholderEnd: "#1f3210",
  },
  nds: {
    title: "NDS 游戏",
    category: "NDS",
    platformLabel: "NDS",
    placeholderStart: "#4aa37d",
    placeholderEnd: "#14362d",
  },
  fc: {
    title: "FC 游戏",
    category: "FC",
    platformLabel: "FC",
    placeholderStart: "#d56a2a",
    placeholderEnd: "#41150d",
  },
  md: {
    title: "MD 游戏",
    category: "MD",
    platformLabel: "MD",
    placeholderStart: "#3f86d9",
    placeholderEnd: "#10284c",
  },
  arcade: {
    title: "街机游戏",
    category: "Arcade",
    platformLabel: "街机",
    placeholderStart: "#e91e63",
    placeholderEnd: "#880e4f",
  },
  later: {
    title: "稍后再玩",
    category: "稍后再玩",
    platformLabel: "收藏",
    placeholderStart: "#b1741f",
    placeholderEnd: "#3c2a10",
  },
};

interface EmulatorCollectionEntry {
  mode: EmulatorLibraryKind;
  title: string;
  subtitle: string;
  total: number;
  samples: CatalogGroup[];
  loading?: boolean;
  loadError?: string;
}

interface CollectionCardSurfacePalette {
  bottom: string;
  mid: string;
  top: string;
}

const COLLECTION_PLATFORM_BADGE_VERSION = "20260404b";
const EMULATOR_MANAGER_ARTWORK_VERSION = "20260404e";
const DEFAULT_COLLECTION_CARD_SURFACE_PALETTE: CollectionCardSurfacePalette = {
  bottom: "#5d6678",
  mid: "#303845",
  top: "#161b24",
};
const COLLECTION_CARD_SURFACE_PALETTES: Record<EmulatorLibraryKind, CollectionCardSurfacePalette> = {
  switch: { bottom: "#e74a2f", mid: "#8f1f28", top: "#1d1319" },
  ps1: { bottom: "#7f8cff", mid: "#384a98", top: "#171726" },
  ps2: { bottom: "#3b83ff", mid: "#1747a0", top: "#121828" },
  ps3: { bottom: "#7f6cff", mid: "#4936a3", top: "#171523" },
  psp: { bottom: "#f39a30", mid: "#9a4e16", top: "#231711" },
  "3ds": { bottom: "#db7a34", mid: "#8c4219", top: "#25150f" },
  gba: { bottom: "#8db43f", mid: "#4c6d1e", top: "#151d12" },
  nds: { bottom: "#57b198", mid: "#2d6d5d", top: "#121d19" },
  fc: { bottom: "#f08a35", mid: "#a2471f", top: "#23130f" },
  md: { bottom: "#4d96e8", mid: "#2352a2", top: "#10192a" },
  arcade: { bottom: "#e91e63", mid: "#ad1457", top: "#2a0e1a" },
};
const COLLECTION_PLATFORM_BADGE_ASSETS: Record<EmulatorLibraryKind, string> = {
  switch: "switch.webp",
  ps1: "ps1.webp",
  ps2: "ps2.webp",
  ps3: "ps3.webp",
  psp: "psp.webp",
  "3ds": "3ds-alt.webp",
  gba: "gba.webp",
  nds: "nds.webp",
  fc: "fc.webp",
  md: "md.webp",
  arcade: "arcade.webp",
};

/**
 * 设置页面 - 模拟器管理器数据定义
 */
interface EmulatorManagerData {
  id: string;
  displayName: string;
  platform: string;
  packageGameId: string;
  gradientColors: CollectionCardSurfacePalette;
  emulatorName: string;
  backgroundAsset: string;
  backgroundSize: string;
  backgroundPosition: string;
  backgroundOpacity: number;
}

const EMULATOR_MANAGER_GRADIENT_COLORS: Record<string, CollectionCardSurfacePalette> = {
  switch:  { bottom: "#ff944e", mid: "#aa4a2d", top: "#1c1114" },
  ps1:     { bottom: "#9db6ff", mid: "#496fdb", top: "#0d1735" },
  ps2:     { bottom: "#6eb1ff", mid: "#255fe0", top: "#0a1231" },
  ps3:     { bottom: "#8f96b3", mid: "#4f5770", top: "#0d1017" },
  psp:     { bottom: "#7fe3ff", mid: "#2b8fe0", top: "#091831" },
  "3ds":   { bottom: "#92e86f", mid: "#4da33d", top: "#0f2011" },
  gba:     { bottom: "#ab98ff", mid: "#6558d7", top: "#171334" },
  nds:     { bottom: "#9af1d5", mid: "#42a88a", top: "#0f201b" },
  fc:      { bottom: "#f3ae68", mid: "#c67030", top: "#26160f" },
  md:      { bottom: "#ff8d9a", mid: "#c34a63", top: "#281018" },
  arcade:  { bottom: "#f067ff", mid: "#8733db", top: "#130a24" },
};

const EMULATOR_MANAGER_LIST: EmulatorManagerData[] = [
  { id: "switch_emulator", displayName: "Switch", platform: "switch", packageGameId: "switch_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.switch, emulatorName: "Eden", backgroundAsset: "switch-yuzu.svg", backgroundSize: "72% auto", backgroundPosition: "center center", backgroundOpacity: 0.28 },
  { id: "ps1_emulator", displayName: "PS1", platform: "ps1", packageGameId: "ps1_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.ps1, emulatorName: "DuckStation", backgroundAsset: "ps1-duckstation.svg", backgroundSize: "72% auto", backgroundPosition: "center center", backgroundOpacity: 0.28 },
  { id: "ps2_emulator", displayName: "PS2", platform: "ps2", packageGameId: "ps2_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.ps2, emulatorName: "PCSX2", backgroundAsset: "ps2-pcsx2.svg", backgroundSize: "84% auto", backgroundPosition: "center center", backgroundOpacity: 0.30 },
  { id: "ps3_emulator", displayName: "PS3", platform: "ps3", packageGameId: "ps3_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.ps3, emulatorName: "RPCS3", backgroundAsset: "ps3-rpcs3.svg", backgroundSize: "70% auto", backgroundPosition: "center center", backgroundOpacity: 0.22 },
  { id: "psp_emulator", displayName: "PSP", platform: "psp", packageGameId: "psp_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.psp, emulatorName: "PPSSPP", backgroundAsset: "psp-ppsspp.png", backgroundSize: "58% auto", backgroundPosition: "center center", backgroundOpacity: 0.34 },
  { id: "3ds_emulator", displayName: "3DS", platform: "3ds", packageGameId: "3ds_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS["3ds"], emulatorName: "Lime3DS", backgroundAsset: "3ds-lime.svg", backgroundSize: "70% auto", backgroundPosition: "center center", backgroundOpacity: 0.28 },
  { id: "gba_emulator", displayName: "GBA", platform: "gba", packageGameId: "gba_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.gba, emulatorName: "mGBA", backgroundAsset: "gba-mgba.png", backgroundSize: "56% auto", backgroundPosition: "center center", backgroundOpacity: 0.32 },
  { id: "nds_emulator", displayName: "NDS", platform: "nds", packageGameId: "nds_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.nds, emulatorName: "melonDS", backgroundAsset: "nds-melonds-banner.png", backgroundSize: "cover", backgroundPosition: "center center", backgroundOpacity: 0.46 },
  { id: "fc_emulator", displayName: "FC", platform: "fc", packageGameId: "fc_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.fc, emulatorName: "Nestopia", backgroundAsset: "fc-nestopia.svg", backgroundSize: "76% auto", backgroundPosition: "center center", backgroundOpacity: 0.24 },
  { id: "md_emulator", displayName: "MD", platform: "md", packageGameId: "md_emulator", gradientColors: EMULATOR_MANAGER_GRADIENT_COLORS.md, emulatorName: "BlastEm", backgroundAsset: "md-console.webp", backgroundSize: "cover", backgroundPosition: "center center", backgroundOpacity: 0.44 },
];

function resolveEmulatorLibraryKind(platform: string): EmulatorLibraryKind | null {
  const normalized = String(platform || "").trim().toLowerCase();
  if (
    normalized === "switch" ||
    normalized === "ps1" ||
    normalized === "ps2" ||
    normalized === "ps3" ||
    normalized === "psp" ||
    normalized === "3ds" ||
    normalized === "gba" ||
    normalized === "nds" ||
    normalized === "fc" ||
    normalized === "md" ||
    normalized === "arcade"
  ) {
    return normalized;
  }
  return null;
}

const EMULATOR_MANAGER_QUICK_CONFIG_PLATFORMS = new Set([
  "switch",
  "ps1",
  "ps2",
  "ps3",
  "psp",
  "3ds",
  "gba",
  "nds",
  "fc",
  "md",
]);

function supportsManagedEmulatorQuickConfig(platform: string): boolean {
  return EMULATOR_MANAGER_QUICK_CONFIG_PLATFORMS.has(String(platform || "").trim().toLowerCase());
}

function buildEmulatorManagerArtworkUrl(assetName: string, proxyBaseUrl = ""): string {
  const normalizedBase = resolveLocalApiBaseUrl(proxyBaseUrl);
  return `${normalizedBase}/tianyi/library/assets/emulator-manager/${assetName}?v=${EMULATOR_MANAGER_ARTWORK_VERSION}`;
}

function getNativeLibraryModeMeta(mode: NativeLibraryKind) {
  return NATIVE_LIBRARY_MODE_META[mode];
}

function getNativeLibraryTabDisplayTitle(mode: NativeLibraryKind): string {
  const meta = getNativeLibraryModeMeta(mode);
  return isHiddenNativeLibraryMode(mode) ? meta.platformLabel : meta.title;
}

function clearNativeLibraryEmulatorTabVisualStyles(node: HTMLElement | null | undefined): void {
  if (!node) return;
  node.style.transform = "";
  node.style.filter = "";
  node.style.fontSize = "";
  node.style.fontWeight = "";
  node.style.color = "";
  node.style.fill = "";
  node.style.stroke = "";
  node.style.opacity = "";
  const descendants = node.querySelectorAll<HTMLElement>("*");
  for (const item of Array.from(descendants)) {
    item.style.fontSize = "";
    item.style.fontWeight = "";
    item.style.color = "";
    item.style.fill = "";
    item.style.stroke = "";
    item.style.opacity = "";
  }
}

function applyNativeLibraryEmulatorTabVisualStyles(
  container: ParentNode | null | undefined,
  enabled: boolean,
): void {
  const classMap = getGamepadTabClassMap();
  if (!classMap || !container) return;
  const tabClass = classMap.Tab;
  if (!tabClass) return;
  const tabs = Array.from(container.querySelectorAll(`.${tabClass}`)) as HTMLElement[];
  for (const tab of tabs) {
    clearNativeLibraryEmulatorTabVisualStyles(tab);
  }
  if (!enabled || tabs.length < 5) return;
}

function buildInlineCollectionPlatformBadge(label: string, start: string, end: string): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="180" height="60" viewBox="0 0 180 60">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${start}" />
          <stop offset="100%" stop-color="${end}" />
        </linearGradient>
      </defs>
      <rect width="180" height="60" rx="10" fill="url(#g)" />
      <rect x="1" y="1" width="178" height="58" rx="9" fill="none" stroke="rgba(255,255,255,0.22)" />
      <text x="90" y="38" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="28" font-weight="800" fill="#ffffff">${label}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildCollectionPlatformBadge(mode: EmulatorLibraryKind, proxyBaseUrl = ""): string {
  const assetName = COLLECTION_PLATFORM_BADGE_ASSETS[mode];
  if (!assetName) {
    if (mode === "fc") {
      return buildInlineCollectionPlatformBadge("FC", "#ef8b38", "#7a2818");
    }
    return buildInlineCollectionPlatformBadge(getNativeLibraryModeMeta(mode).platformLabel, "#5d6678", "#222833");
  }
  const normalizedBase = resolveLocalApiBaseUrl(proxyBaseUrl);
  return `${normalizedBase}/tianyi/library/assets/collection-consoles/${assetName}?v=${COLLECTION_PLATFORM_BADGE_VERSION}`;
}

function isHiddenNativeLibraryMode(mode: NativeLibraryKind): boolean {
  return mode !== "later" && mode !== "library" && mode !== "resource_pool" && mode !== "installed" && mode !== "collections";
}

function getVisibleLibraryTabModes(mode: NativeLibraryKind): NativeLibraryKind[] {
  if (!isHiddenNativeLibraryMode(mode)) {
    return NATIVE_LIBRARY_VISIBLE_MODE_ORDER;
  }
  return [...EMULATOR_LIBRARY_MODE_ORDER];
}

function getAdjacentNativeLibraryMode(mode: NativeLibraryKind, direction: "prev" | "next"): NativeLibraryKind {
  const cycle = isHiddenNativeLibraryMode(mode) ? EMULATOR_LIBRARY_MODE_ORDER : NATIVE_LIBRARY_VISIBLE_MODE_ORDER;
  const currentIndex = Math.max(0, cycle.indexOf(mode as EmulatorLibraryKind & NativeLibraryKind));
  const delta = direction === "next" ? 1 : -1;
  return cycle[(currentIndex + delta + cycle.length) % cycle.length] as NativeLibraryKind;
}

function getCollectionGridVirtualPosition(index: number): { row: number; column: number } {
  const safeIndex = Math.max(0, index);
  const row = Math.floor(safeIndex / COLLECTION_GRID_COLUMNS);
  return { row, column: safeIndex % COLLECTION_GRID_COLUMNS };
}

const EMULATOR_PLATFORM_CATEGORY_TAGS = new Set(["ps1", "ps2", "ps3", "psp", "3ds", "gba", "nds", "fc", "md", "arcade"]);

function extractCatalogCategoryTags(
  value: string,
  options?: {
    excludePlatformTags?: boolean;
  },
): string[] {
  const normalized = String(value || "").trim();
  if (!normalized) return [];
  const excludePlatformTags = Boolean(options?.excludePlatformTags);
  const tags = normalized
    .split(/[\/／|｜、,，]+/g)
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .filter((item) => !excludePlatformTags || !EMULATOR_PLATFORM_CATEGORY_TAGS.has(item.toLowerCase()));
  return tags.length > 0 ? Array.from(new Set(tags)) : excludePlatformTags ? [] : [normalized];
}

function parseLibraryRouteModeFromLocation(): LibraryRouteMode {
  try {
    const params = new URLSearchParams(String(window.location?.search || ""));
    const raw = String(params.get("mode") || "").trim().toLowerCase();
    return raw === "search" ? "search" : "full";
  } catch {
    return "full";
  }
}

function catalogItemIdentity(item: (Partial<CatalogItem> & { group_key?: string }) | null | undefined): string {
  const groupKey = String(item?.group_key || "").trim();
  if (groupKey) return `group:${groupKey}`;
  const gameId = String(item?.game_id || "").trim();
  const downUrl = String(item?.down_url || "").trim();
  return `${gameId}||${downUrl}`;
}

function mergeCatalogItems<T extends Partial<CatalogItem> & { group_key?: string }>(existing: T[], incoming: T[]): T[] {
  const merged = new Map<string, T>();
  for (const item of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!item || typeof item !== "object") continue;
    const token = catalogItemIdentity(item);
    if (!token || token === "||") continue;
    merged.set(token, item);
  }
  return Array.from(merged.values());
}

function normalizeLibraryTitleKey(rawTitle: string): string {
  const raw = String(rawTitle || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";

  const parts = raw
    .split(/[\/|｜]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const englishParts = parts.filter((part) => /[A-Za-z]/.test(part));
  const english = englishParts.length > 0 ? englishParts[englishParts.length - 1] : "";
  if (english) {
    let key = english
      .replace(/[\u2010-\u2015]/g, "-")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .toLowerCase();
    key = key.replace(/\b(digital\s+deluxe|deluxe|gold|ultimate|complete|definitive|collector'?s|premium)\s+edition\b/g, "");
    key = key.replace(/\s+edition\b/g, "");
    key = key.replace(/\s+/g, " ").trim();
    return key;
  }

  const cn = parts[0] || raw;
  let key = cn
    .replace(/\s+/g, " ")
    .replace(/(?:\s*[（(【\[].*?[）)】\]])+$/g, "")
    .trim();
  key = key.replace(/(数字豪华版|豪华版|黄金版|终极版|完整版|完全版|决定版|年度版|传奇版|典藏版|加强版)\s*$/g, "").trim();
  return key ? key.toLowerCase() : "";
}

function catalogGroupKey(item: CatalogItem): string {
  const appId = Number(item.app_id || 0);
  if (Number.isFinite(appId) && appId > 0) return `appid:${Math.floor(appId)}`;
  const normalized = normalizeLibraryTitleKey(String(item.title || ""));
  const platform = String(item.platform || "").trim().toLowerCase();
  if (normalized) return platform ? `platform:${platform}:title:${normalized}` : `title:${normalized}`;
  return `misc:${String(item.game_id || item.title || "").trim()}`;
}

function getFixedGridRowBounds(index: number, total: number, columns: number): { rowStart: number; rowEnd: number } {
  const safeColumns = Math.max(1, Math.floor(Number(columns || 0)) || 1);
  const safeTotal = Math.max(0, Math.floor(Number(total || 0)) || 0);
  const safeIndex = Math.max(0, Math.min(Math.floor(Number(index || 0)) || 0, Math.max(safeTotal - 1, 0)));
  const rowStart = Math.floor(safeIndex / safeColumns) * safeColumns;
  const rowEnd = Math.min(rowStart + safeColumns - 1, Math.max(safeTotal - 1, 0));
  return { rowStart, rowEnd };
}

function findFixedGridVerticalTargetIndex(
  currentIndex: number,
  total: number,
  columns: number,
  direction: "up" | "down",
): number {
  const safeColumns = Math.max(1, Math.floor(Number(columns || 0)) || 1);
  const safeTotal = Math.max(0, Math.floor(Number(total || 0)) || 0);
  if (safeTotal <= 0) return -1;
  const safeIndex = Math.max(0, Math.min(Math.floor(Number(currentIndex || 0)) || 0, safeTotal - 1));
  const currentRow = Math.floor(safeIndex / safeColumns);
  const currentColumn = safeIndex % safeColumns;
  const targetRow = direction === "up" ? currentRow - 1 : currentRow + 1;
  if (targetRow < 0) return -1;
  const rowStart = targetRow * safeColumns;
  if (rowStart >= safeTotal) return -1;
  const rowEnd = Math.min(rowStart + safeColumns - 1, safeTotal - 1);
  return Math.min(rowStart + currentColumn, rowEnd);
}

function isSearchButtonPressed(button: number): boolean {
  return button === GamepadButton.OPTIONS;
}

function variantSortWeight(titleRaw: string): number {
  const title = String(titleRaw || "");
  const lower = title.toLowerCase();
  let weight = 0;
  if (/(豪华版|数字豪华版|黄金版|终极版|完整版|完全版|决定版|年度版|传奇版|典藏版|加强版)/.test(title)) weight += 10;
  if (/(deluxe|digital deluxe|gold|ultimate|complete|definitive|collector|premium)\s+edition/.test(lower)) weight += 10;
  if (/\b(beta|demo|test|playtest)\b/.test(lower)) weight += 30;
  return weight;
}

function extractVariantVersionToken(item: Partial<CatalogItem> | null | undefined): string {
  const candidates = [item?.version, item?.openpath, item?.open_path, item?.title];
  for (const candidate of candidates) {
    const text = String(candidate || "").trim();
    if (!text) continue;
    const match = text.match(/(?:^|[^A-Za-z0-9])v?(\d+(?:[._-]\d+){1,5})/i);
    if (match?.[1]) return match[1].replace(/[._-]+/g, ".");
  }
  return "";
}

function extractCatalogVariantVersionMeta(item: Partial<CatalogItem> | null | undefined): {
  raw: string;
  shareUser: string;
  versionText: string;
  versionToken: string;
  badgeText: string;
} {
  const raw = String(item?.version || "")
    .replace(/\s+/g, " ")
    .trim();
  const normalizedRaw = raw.replace(/\s*\/\s*/g, "/");
  const parts = normalizedRaw
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  const shareUser = parts.length >= 2 ? parts[0] || "" : "";
  const versionText = parts.length >= 2 ? parts.slice(1).join("/") : normalizedRaw;
  const versionToken = extractVariantVersionToken(item);
  const badgeText = versionToken ? `v${versionToken}` : versionText;
  return {
    raw: normalizedRaw,
    shareUser,
    versionText,
    versionToken,
    badgeText,
  };
}

function splitCatalogDisplayTitles(item: Partial<CatalogItem> | null | undefined): {
  titleZh: string;
  titleEn: string;
  titleDisplay: string;
} {
  const normalize = (value: string) => String(value || "").replace(/\s+/g, " ").trim();
  const hasCjk = (value: string) => /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(value);

  const directZh = normalize(String(item?.title_zh || ""));
  const directEn = normalize(String(item?.title_en || ""));
  if (directZh || directEn) {
    const titleZh = directZh;
    const titleEn = directEn && directEn !== directZh ? directEn : "";
    return {
      titleZh,
      titleEn,
      titleDisplay: titleZh || titleEn,
    };
  }

  const rawTitle = normalize(String(item?.title || ""));
  if (!rawTitle) return { titleZh: "", titleEn: "", titleDisplay: "" };

  const parts = rawTitle
    .split("/")
    .map((part) => normalize(part))
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0] || "";
    const second = parts.slice(1).join(" / ");
    if (hasCjk(first) && !hasCjk(second)) {
      return { titleZh: first, titleEn: second, titleDisplay: first };
    }
    if (!hasCjk(first) && hasCjk(second)) {
      return { titleZh: second, titleEn: first, titleDisplay: second };
    }
    return { titleZh: first, titleEn: second, titleDisplay: first || second };
  }

  if (hasCjk(rawTitle)) {
    return { titleZh: rawTitle, titleEn: "", titleDisplay: rawTitle };
  }
  return { titleZh: "", titleEn: rawTitle, titleDisplay: rawTitle };
}

function buildCatalogVariantLabel(item: Partial<CatalogItem> | null | undefined): string {
  const titles = splitCatalogDisplayTitles(item);
  return titles.titleZh || titles.titleEn || String(item?.title || "").trim();
}

function compareVersionTokensDesc(leftRaw: string, rightRaw: string): number {
  const left = String(leftRaw || "").trim();
  const right = String(rightRaw || "").trim();
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;

  const toParts = (value: string) =>
    value
      .split(".")
      .map((part) => Number(part))
      .filter((part) => Number.isFinite(part));

  const leftParts = toParts(left);
  const rightParts = toParts(right);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const l = leftParts[index] ?? 0;
    const r = rightParts[index] ?? 0;
    if (l !== r) return l > r ? -1 : 1;
  }
  return 0;
}

function sortCatalogVariants(items: CatalogItem[]): CatalogItem[] {
  return [...(Array.isArray(items) ? items : [])].sort((left, right) => {
    const versionCompare = compareVersionTokensDesc(extractVariantVersionToken(left), extractVariantVersionToken(right));
    if (versionCompare !== 0) return versionCompare;
    const leftWeight = variantSortWeight(left.title);
    const rightWeight = variantSortWeight(right.title);
    if (leftWeight !== rightWeight) return leftWeight - rightWeight;
    const leftTitle = String(left.title || "");
    const rightTitle = String(right.title || "");
    if (leftTitle.length !== rightTitle.length) return leftTitle.length - rightTitle.length;
    return Number(right.size_bytes || 0) - Number(left.size_bytes || 0);
  });
}

function groupCatalogItems(items: CatalogItem[]): CatalogGroup[] {
  const grouped = new Map<string, CatalogItem[]>();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object") continue;
    const token = catalogItemIdentity(item);
    if (!token || token === "||") continue;
    const groupKey = catalogGroupKey(item);
    const list = grouped.get(groupKey) || [];
    list.push(item);
    grouped.set(groupKey, list);
  }

  const groups: CatalogGroup[] = [];
  for (const [groupKey, variantsRaw] of grouped.entries()) {
    const variants = sortCatalogVariants(variantsRaw);
    const representative = variants[0];
    if (!representative) continue;
    groups.push({
      ...representative,
      group_key: groupKey,
      variants,
      variant_count: variants.length,
    });
  }
  return groups;
}

function sortCatalogGroups(groups: CatalogGroup[], sortMode: LibrarySortMode, query: string): CatalogGroup[] {
  void query;
  const next = [...(Array.isArray(groups) ? groups : [])];

  if (sortMode === "default") {
    return next;
  }

  if (sortMode === "relevance") {
    return next;
  }

  if (sortMode === "size_desc") {
    next.sort((left, right) => Number(right.size_bytes || 0) - Number(left.size_bytes || 0));
    return next;
  }
  if (sortMode === "size_asc") {
    next.sort((left, right) => Number(left.size_bytes || 0) - Number(right.size_bytes || 0));
    return next;
  }
  if (sortMode === "platform") {
    const platformOrder: NativeLibraryKind[] = ["library", "resource_pool", "installed", "switch", "ps1", "ps2", "ps3", "psp", "3ds", "gba", "nds", "fc", "md", "arcade", "later"];
    const rankOf = (item: CatalogGroup) => {
      const mode = resolveCatalogLibraryMode(item);
      const rank = platformOrder.indexOf(mode);
      return rank >= 0 ? rank : platformOrder.length;
    };
    next.sort((left, right) => {
      const rankDiff = rankOf(left) - rankOf(right);
      if (rankDiff !== 0) return rankDiff;

      const leftAddedAt = Math.max(
        0,
        Number(left.play_later_updated_at || left.play_later_added_at || left.variants?.[0]?.play_later_updated_at || left.variants?.[0]?.play_later_added_at || 0),
      );
      const rightAddedAt = Math.max(
        0,
        Number(right.play_later_updated_at || right.play_later_added_at || right.variants?.[0]?.play_later_updated_at || right.variants?.[0]?.play_later_added_at || 0),
      );
      if (rightAddedAt !== leftAddedAt) return rightAddedAt - leftAddedAt;

      return String(left.title || "").localeCompare(String(right.title || ""), "zh-Hans-CN", {
        numeric: true,
        sensitivity: "base",
      });
    });
    return next;
  }

  next.sort((left, right) =>
    String(left.title || "").localeCompare(String(right.title || ""), "zh-Hans-CN", {
      numeric: true,
      sensitivity: "base",
    }),
  );
  return next;
}

function normalizeCatalogResponseItems(
  items: Array<CatalogGroup | CatalogItem | null | undefined>,
  sortMode: LibrarySortMode,
  query: string,
): CatalogGroup[] {
  const validItems = (Array.isArray(items) ? items : []).filter(Boolean) as Array<CatalogGroup | CatalogItem>;
  if (!validItems.length) return [];

  const hasServerGroups = validItems.some((item) => {
    const groupKey = String((item as Partial<CatalogGroup>).group_key || "").trim();
    const variants = (item as Partial<CatalogGroup>).variants;
    return Boolean(groupKey) || Array.isArray(variants);
  });

  if (!hasServerGroups) {
    return sortCatalogGroups(groupCatalogItems(validItems as CatalogItem[]), sortMode, query);
  }

  return validItems.map((item) => {
    const next = item as CatalogGroup;
    const variantsRaw = Array.isArray(next.variants) && next.variants.length > 0 ? next.variants : [next];
    const variants = sortCatalogVariants(variantsRaw);
    const representative = variants[0] || next;
    const normalizedGroupKey =
      String(next.group_key || "").trim() ||
      (Number(representative.app_id || 0) > 0
        ? `appid:${Math.floor(Number(representative.app_id || 0))}`
        : catalogGroupKey(representative));
    return {
      ...representative,
      ...next,
      group_key: normalizedGroupKey,
      variants,
      variant_count: Math.max(1, Number(next.variant_count || variants.length || 1)),
    };
  });
}

function isInlineSvgCatalogCoverDataUrl(value: string | undefined | null): boolean {
  const next = String(value || "").trim().toLowerCase();
  return next.startsWith("data:image/svg+xml");
}

function sanitizeCatalogCoverCandidate(value: string | undefined | null): string {
  const next = String(value || "").trim();
  if (!next) return "";
  if (isInlineSvgCatalogCoverDataUrl(next)) return "";
  return next;
}

function extractBuiltInCatalogCover(item: Partial<CatalogItem> | null | undefined): string {
  const directCandidateKeys = [
    "display_cover_url",
    "preview_cover_url",
    "square_cover_url",
    "cover_url",
    "remote_square_cover_url",
    "remote_cover_url",
    "cover",
    "image_url",
    "image",
    "pic_url",
    "pic",
    "thumbnail",
    "poster",
  ] as const;
  for (const key of directCandidateKeys) {
    const value = sanitizeCatalogCoverCandidate(String(item?.[key] || ""));
    if (!value) continue;
    if (isLocalCatalogProxyImageUrl(value)) continue;
    if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/") || value.startsWith("data:image/")) {
      return value;
    }
  }
  const proxyCandidateKeys = ["display_cover_url", "preview_cover_url", "proxy_square_cover_url", "proxy_cover_url"] as const;
  for (const key of proxyCandidateKeys) {
    const value = sanitizeCatalogCoverCandidate(String(item?.[key] || ""));
    if (!value) continue;
    if (!isLocalCatalogProxyImageUrl(value)) continue;
    if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/") || value.startsWith("data:image/")) {
      return value;
    }
  }
  return "";
}

function isLocalCatalogProxyImageUrl(value: string | undefined | null): boolean {
  const next = String(value || "").trim().toLowerCase();
  if (!next) return false;
  return (
    next.includes("/api/tianyi/emulator/") && next.includes("/cover-image")
  ) || next.includes("/api/tianyi/steam/grid-image");
}

function isQqdocsCatalogGameId(value: string | undefined | null): boolean {
  return String(value || "").trim().toLowerCase().startsWith("qqdocs:");
}

function isManagedEmulatorPackageCatalogGameId(value: string | undefined | null): boolean {
  return String(value || "").trim().toLowerCase().endsWith("_emulator");
}

function hasDirectCatalogCoverUrl(item: Partial<CatalogItem> | null | undefined): boolean {
  if (!item) return false;
  const candidateKeys = [
    "display_cover_url",
    "preview_cover_url",
    "square_cover_url",
    "cover_url",
    "remote_square_cover_url",
    "remote_cover_url",
    "cover",
    "image_url",
    "image",
    "pic_url",
    "pic",
    "thumbnail",
    "poster",
  ] as const;
  for (const key of candidateKeys) {
    const value = sanitizeCatalogCoverCandidate(String(item?.[key] || ""));
    if (!value) continue;
    if (isLocalCatalogProxyImageUrl(value)) continue;
    return true;
  }
  return false;
}

function hasSquareCatalogCoverUrl(item: Partial<CatalogItem> | null | undefined): boolean {
  if (!item) return false;
  const candidateKeys = [
    "display_cover_url",
    "preview_cover_url",
    "square_cover_url",
    "remote_square_cover_url",
    "proxy_square_cover_url",
  ] as const;
  for (const key of candidateKeys) {
    const value = sanitizeCatalogCoverCandidate(String(item?.[key] || ""));
    if (!value) continue;
    return true;
  }
  return false;
}

function hasLocalProxyCatalogCover(item: Partial<CatalogItem> | null | undefined): boolean {
  if (!item) return false;
  const proxyCandidateKeys = [
    "display_cover_url",
    "preview_cover_url",
    "proxy_square_cover_url",
    "proxy_cover_url",
  ] as const;
  for (const key of proxyCandidateKeys) {
    const value = String(item?.[key] || "").trim();
    if (value && isLocalCatalogProxyImageUrl(value)) return true;
  }
  if (
    Array.isArray(item.cover_candidates) &&
    item.cover_candidates.some((candidate) => isLocalCatalogProxyImageUrl(String(candidate || "").trim()))
  ) {
    return true;
  }
  return false;
}

function shouldSkipProxyOnlyCatalogResolve(mode: NativeLibraryKind): boolean {
  return mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade";
}

function collectCatalogCoverCandidates(
  item: Partial<CatalogItem> | null | undefined,
  cover: CatalogCoverData | null | undefined,
  proxyBaseUrl = "",
): string[] {
  const mode = resolveCatalogLibraryMode(item);
  const candidates: string[] = [];
  const rawCoverCandidates = Array.isArray(item?.cover_candidates) ? item.cover_candidates : [];
  const normalizeCandidate = (value: string | undefined | null) => {
    const next = sanitizeCatalogCoverCandidate(value);
    if (!next) return "";
    if (next.startsWith("/api/tianyi/")) {
      const normalizedBase = resolveLocalApiBaseUrl(proxyBaseUrl);
      if (normalizedBase) return appendLocalCatalogImageCacheBust(`${normalizedBase}${next}`);
    }
    return appendLocalCatalogImageCacheBust(next);
  };
  const push = (value: string | undefined | null) => {
    const next = normalizeCandidate(value);
    if (!next || candidates.includes(next)) return;
    candidates.push(next);
  };
  const pushReal = (value: string | undefined | null) => {
    const next = normalizeCandidate(value);
    if (!next || isLocalCatalogProxyImageUrl(next) || candidates.includes(next)) return;
    candidates.push(next);
  };

  if (mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade") {
    // Emulator pages already receive a backend-ranked candidate list.
    // Preserve that order so local proxy/static covers can win first paint.
    for (const candidate of rawCoverCandidates) {
      push(candidate);
    }
    push(String(item?.display_cover_url || "").trim());
    push(String(item?.preview_cover_url || "").trim());
    push(String(item?.proxy_square_cover_url || "").trim());
    push(String(item?.proxy_cover_url || "").trim());
    push(buildEmulatorProxyCoverUrl(item, cover, proxyBaseUrl));

    pushReal(String(cover?.square_cover_url || "").trim());
    pushReal(String(cover?.cover_url || "").trim());
    pushReal(extractBuiltInCatalogCover(item));
    pushReal(String(item?.square_cover_url || "").trim());
    pushReal(String(item?.cover_url || "").trim());
    pushReal(String(item?.remote_square_cover_url || "").trim());
    pushReal(String(item?.remote_cover_url || "").trim());
    for (const candidate of buildSteamPortraitCoverCandidates(Number(cover?.app_id || item?.app_id || 0))) {
      push(candidate);
    }
    return candidates;
  }

  for (const candidate of rawCoverCandidates) {
    pushReal(candidate);
  }
  pushReal(String(item?.display_cover_url || "").trim());
  pushReal(String(item?.preview_cover_url || "").trim());
  push(String(item?.square_cover_url || "").trim());
  for (const candidate of buildSteamPortraitCoverCandidates(Number(cover?.app_id || item?.app_id || 0))) {
    push(candidate);
  }
  push(String(item?.cover_url || "").trim());
  push(String(item?.remote_square_cover_url || "").trim());
  push(String(item?.remote_cover_url || "").trim());
  push(String(cover?.square_cover_url || "").trim());
  push(String(cover?.cover_url || "").trim());
  push(extractBuiltInCatalogCover(item));

  return candidates;
}

const LOCAL_CATALOG_IMAGE_CACHE_BUSTER = `fd${Date.now().toString(36)}`;

function appendLocalCatalogImageCacheBust(value: string | undefined | null): string {
  const next = String(value || "").trim();
  if (!next) return "";

  const applyUrl = (url: URL): string => {
    const pathname = String(url.pathname || "").trim();
    const emulatorCoverMatch = pathname.match(/^\/api\/tianyi\/emulator\/([^/]+)\/cover-image$/);
    if (emulatorCoverMatch) {
      const platform = String(emulatorCoverMatch[1] || "").trim().toLowerCase();
      if (platform !== "switch") {
        return url.toString();
      }
      url.searchParams.set("_fdcb", LOCAL_CATALOG_IMAGE_CACHE_BUSTER);
      return url.toString();
    }
    if (pathname !== "/api/tianyi/steam/grid-image") return url.toString();
    url.searchParams.set("_fdcb", LOCAL_CATALOG_IMAGE_CACHE_BUSTER);
    return url.toString();
  };

  try {
    if (next.startsWith("http://") || next.startsWith("https://")) {
      return applyUrl(new URL(next));
    }
    if (next.startsWith("/api/tianyi/")) {
      const relativeUrl = new URL(next, "http://127.0.0.1");
      applyUrl(relativeUrl);
      return `${relativeUrl.pathname}${relativeUrl.search}${relativeUrl.hash}`;
    }
  } catch {
    return next;
  }

  return next;
}

function buildSteamPortraitCoverCandidates(appIdRaw: number): string[] {
  const appId = Number(appIdRaw || 0);
  if (!Number.isFinite(appId) || appId <= 0) return [];
  const id = Math.floor(appId);
  return [
    `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
    `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900_2x.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`,
  ];
}

function buildEmulatorProxyCoverUrl(
  item: Partial<CatalogItem> | null | undefined,
  cover?: CatalogCoverData | null | undefined,
  proxyBaseUrl = "",
): string {
  if (!item) return "";
  const mode = resolveCatalogLibraryMode(item);
  if (mode !== "ps1" && mode !== "ps2" && mode !== "ps3" && mode !== "psp" && mode !== "3ds" && mode !== "gba" && mode !== "nds" && mode !== "fc" && mode !== "md" && mode !== "arcade") return "";
  const gameId = String(item.game_id || "").trim();
  if (!gameId) return "";
  if (isQqdocsCatalogGameId(gameId) || isManagedEmulatorPackageCatalogGameId(gameId)) return "";
  const normalizedBase = resolveLocalApiBaseUrl(proxyBaseUrl);
  const sourceUrl = String(cover?.square_cover_url || cover?.cover_url || item.square_cover_url || item.cover_url || "").trim();
  const route =
    !sourceUrl && mode === "ps1"
      ? `/api/tianyi/emulator/ps1/cover-image?game_id=${encodeURIComponent(gameId)}`
      : `/api/tianyi/emulator/${mode}/cover-image?game_id=${encodeURIComponent(gameId)}`;
  return appendLocalCatalogImageCacheBust(normalizedBase ? `${normalizedBase}${route}` : route);
}

function buildPreferredCoverCandidates(
  item: Partial<CatalogItem> | null | undefined,
  cover: CatalogCoverData | null | undefined,
  proxyBaseUrl = "",
): string[] {
  return collectCatalogCoverCandidates(item, cover, proxyBaseUrl);
}

function normalizeCatalogCoverData(
  data: Partial<CatalogCoverData> | null | undefined,
  fallbackAppId = 0,
): CatalogCoverData {
  return {
    cover_url: sanitizeCatalogCoverCandidate(data?.cover_url),
    square_cover_url: sanitizeCatalogCoverCandidate(data?.square_cover_url),
    source: String(data?.source || ""),
    matched_title: String(data?.matched_title || ""),
    app_id: Number(data?.app_id || fallbackAppId || 0),
    protondb_tier: String(data?.protondb_tier || ""),
    cached: Boolean(data?.cached),
  };
}

function hasPositiveCatalogCoverData(data: Partial<CatalogCoverData> | null | undefined): boolean {
  if (!data) return false;
  if (sanitizeCatalogCoverCandidate(data.cover_url)) return true;
  if (sanitizeCatalogCoverCandidate(data.square_cover_url)) return true;
  if (Math.max(0, Number(data.app_id || 0)) > 0) return true;
  return false;
}

function isCatalogCoverResolveCoolingDown(failureUntilMap: Record<string, number>, cacheKey: string): boolean {
  const until = Math.max(0, Number(failureUntilMap[cacheKey] || 0));
  if (until <= 0) return false;
  if (until <= Date.now()) {
    delete failureUntilMap[cacheKey];
    return false;
  }
  return true;
}

async function maybeReloadFreedeckBackendForResourcePoolSubmit(error: unknown): Promise<boolean> {
  if (!isMissingResourcePoolSubmitCallableError(error)) return false;
  if (!freedeckBackendReloadPromise) {
    freedeckBackendReloadPromise = (async () => {
      await reloadPluginBackend(STORE_PLUGIN_NAME);
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1200);
      });
    })().finally(() => {
      freedeckBackendReloadPromise = null;
    });
  }
  try {
    await freedeckBackendReloadPromise;
  } catch {
    // ignore
  }
  return true;
}

function shouldResolveCatalogCover(item: Partial<CatalogItem> | null | undefined): boolean {
  if (!item) return false;
  const mode = resolveCatalogLibraryMode(item);
  if (
    mode === "resource_pool" &&
    hasDirectCatalogCoverUrl(item) &&
    !hasSquareCatalogCoverUrl(item) &&
    Number(item.app_id || 0) <= 0
  ) {
    return true;
  }
  if (shouldSkipProxyOnlyCatalogResolve(mode) && !hasDirectCatalogCoverUrl(item) && hasLocalProxyCatalogCover(item)) {
    return false;
  }
  if (
    Array.isArray(item.cover_candidates) &&
    item.cover_candidates.some((candidate) => {
      const value = String(candidate || "").trim();
      return Boolean(value) && !isLocalCatalogProxyImageUrl(value);
    })
  ) {
    return false;
  }
  if (hasDirectCatalogCoverUrl(item)) return false;
  if (Number(item.app_id || 0) > 0) return false;
  return true;
}

function buildReliableCatalogPreviewCover(
  item: Partial<CatalogItem> | null | undefined,
  cover: CatalogCoverData | null | undefined,
  fallbackCover: string,
  proxyBaseUrl = "",
): string {
  const candidates = collectCatalogCoverCandidates(item, cover, proxyBaseUrl);
  return candidates[0] || fallbackCover;
}

function shouldContainCatalogCover(
  candidateRaw: string | null | undefined,
  item: Partial<CatalogItem> | null | undefined,
  cover: CatalogCoverData | null | undefined,
): boolean {
  const candidate = String(candidateRaw || "").trim().toLowerCase();
  if (!candidate || candidate.startsWith("data:image/")) return false;
  if (candidate.includes("/named_snaps/") || candidate.includes("/named_titles/")) return true;
  if (!candidate.includes("/api/tianyi/emulator/")) return false;

  const sourceHints = [
    String(item?.square_cover_url || "").trim(),
    String(item?.cover_url || "").trim(),
    String(item?.remote_square_cover_url || "").trim(),
    String(item?.remote_cover_url || "").trim(),
    String(cover?.square_cover_url || "").trim(),
    String(cover?.cover_url || "").trim(),
  ]
    .join("\n")
    .toLowerCase();
  return sourceHints.includes("/named_snaps/") || sourceHints.includes("/named_titles/");
}

function resolvePreviewCoverProbeTimeoutMs(candidateRaw: string | null | undefined): number {
  const candidate = String(candidateRaw || "").trim();
  if (!candidate) return 9000;
  if (candidate.startsWith("data:image/")) return 0;
  if (candidate.includes("/api/tianyi/emulator/")) return 15000;
  if (candidate.includes("/api/tianyi/catalog/cover")) return 10000;
  if (candidate.includes("/api/tianyi/steam-grid-image")) return 8000;
  if (
    candidate.startsWith("http://127.0.0.1") ||
    candidate.startsWith("https://127.0.0.1") ||
    candidate.startsWith("http://localhost") ||
    candidate.startsWith("https://localhost") ||
    candidate.includes("/api/tianyi/")
  ) {
    return 10000;
  }
  return 9000;
}

function warmLibraryCoverCandidates(candidates: string[], limit = 2): void {
  if (typeof window === "undefined" || typeof window.Image === "undefined") return;
  let remaining = Math.max(0, Number(limit || 0));
  for (const candidate of candidates) {
    if (remaining <= 0) break;
    const url = String(candidate || "").trim();
    if (!url || url.startsWith("data:image/")) continue;
    if (WARMED_LIBRARY_COVER_URLS.has(url)) continue;
    WARMED_LIBRARY_COVER_URLS.add(url);
    try {
      const image = new window.Image();
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.src = url;
      remaining -= 1;
    } catch {
      // ignore
    }
  }
}

function buildPriorityLibraryCoverGroups(
  groups: CatalogGroup[],
  selectedGroup: CatalogGroup | null,
  windowSize: number,
): CatalogGroup[] {
  const list = Array.isArray(groups) ? groups.filter(Boolean) : [];
  if (!list.length) return [];

  const normalizedWindow = Math.max(1, Number(windowSize || 0));
  const selectedKey = String(selectedGroup?.group_key || "").trim();
  const selectedIndex = selectedKey
    ? list.findIndex((item) => String(item?.group_key || "").trim() === selectedKey)
    : -1;
  if (selectedIndex < 0) {
    return list.slice(0, normalizedWindow);
  }

  const backward = Math.min(4, Math.floor((normalizedWindow - 1) / 2));
  let start = Math.max(0, selectedIndex - backward);
  let end = Math.min(list.length, start + normalizedWindow);
  start = Math.max(0, end - normalizedWindow);
  const prioritized = list.slice(start, end);
  if (!prioritized.some((item) => String(item?.group_key || "").trim() === selectedKey)) {
    prioritized.unshift(list[selectedIndex]);
  }

  const unique: CatalogGroup[] = [];
  const seen = new Set<string>();
  for (const item of prioritized) {
    const key = String(item?.group_key || item?.game_id || item?.title || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= normalizedWindow) break;
  }
  return unique;
}

function escapeSvgText(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function measurePlaceholderTitleUnit(char: string): number {
  if (!char) return 0;
  if (/\s/.test(char)) return 0.32;
  if (/[A-Z0-9]/.test(char)) return 0.72;
  if (/[a-z]/.test(char)) return 0.62;
  if (/[\-_/\\|:：.]/.test(char)) return 0.42;
  return 1;
}

function truncatePlaceholderTitleLine(line: string, maxUnits: number): string {
  const chars = Array.from(String(line || ""));
  let units = 0;
  let output = "";
  for (const char of chars) {
    const nextUnits = units + measurePlaceholderTitleUnit(char);
    if (nextUnits > Math.max(1, maxUnits - 0.9)) break;
    output += char;
    units = nextUnits;
  }
  return output.trim() || String(line || "").trim().slice(0, 1) || "Freedeck";
}

function wrapPlaceholderTitleLines(titleRaw: string, maxUnitsPerLine: number, maxLines: number): string[] {
  const source = String(titleRaw || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  if (!source) return ["Freedeck"];

  const segments = source
    .split("\n")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const lines: string[] = [];

  for (const segment of segments.length > 0 ? segments : [source]) {
    let current = "";
    let units = 0;
    for (const char of Array.from(segment)) {
      const charUnits = measurePlaceholderTitleUnit(char);
      if (current && units + charUnits > maxUnitsPerLine) {
        lines.push(current.trim());
        current = char;
        units = charUnits;
        if (lines.length >= maxLines) break;
        continue;
      }
      current += char;
      units += charUnits;
    }
    if (lines.length >= maxLines) break;
    if (current.trim()) {
      lines.push(current.trim());
    }
    if (lines.length >= maxLines) break;
  }

  const normalized = lines.filter(Boolean).slice(0, Math.max(1, maxLines));
  if (normalized.length <= 0) return ["Freedeck"];
  if (segments.length > normalized.length || normalized.join("").length < source.replace(/\n/g, "").length) {
    const lastIndex = normalized.length - 1;
    normalized[lastIndex] = `${truncatePlaceholderTitleLine(normalized[lastIndex], maxUnitsPerLine)}…`;
  }
  return normalized;
}

function buildLibraryPlaceholderCover(
  item: Partial<CatalogItem> | null | undefined,
  mode: NativeLibraryKind,
  shape: "portrait" | "hero" = "portrait",
): string {
  void mode;
  const width = shape === "hero" ? 1280 : 600;
  const height = shape === "hero" ? 720 : 900;
  const titles = splitCatalogDisplayTitles(item);
  const title = titles.titleZh || titles.titleDisplay || String(item?.title || "Freedeck").trim() || "Freedeck";
  const titleLines = wrapPlaceholderTitleLines(title, shape === "hero" ? 18 : 8.2, 2);
  const fontSize = shape === "hero" ? 68 : 64;
  const lineHeight = shape === "hero" ? 96 : 102;
  const titleTop = shape === "hero" ? 92 : 136;
  const titleTs = titleLines
    .map((line, index) => {
      const dy = index === 0 ? 0 : lineHeight;
      return `<tspan x="50%" dy="${dy}">${escapeSvgText(line)}</tspan>`;
    })
    .join("");
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="coverGlow" cx="50%" cy="4%" r="145%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.12" />
      <stop offset="18%" stop-color="#ffffff" stop-opacity="0.06" />
      <stop offset="34%" stop-color="#ffffff" stop-opacity="0.02" />
      <stop offset="55%" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="coverBg" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="#505d6c" />
      <stop offset="44%" stop-color="#3f4b59" />
      <stop offset="100%" stop-color="#27313c" />
    </linearGradient>
    <linearGradient id="coverVeil" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.07" />
      <stop offset="12%" stop-color="#000000" stop-opacity="0" />
      <stop offset="88%" stop-color="#000000" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.07" />
    </linearGradient>
    <linearGradient id="coverShade" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.015" />
      <stop offset="18%" stop-color="#ffffff" stop-opacity="0" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.08" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#coverBg)" />
  <rect width="${width}" height="${height}" fill="url(#coverGlow)" />
  <rect width="${width}" height="${height}" fill="url(#coverVeil)" />
  <rect width="${width}" height="${height}" fill="url(#coverShade)" />
  <rect width="${width}" height="${height}" fill="none" stroke="#ffffff" stroke-opacity="0.03" stroke-width="1" />
  <text
    x="50%"
    y="${titleTop}"
    fill="rgba(255,255,255,0.78)"
    text-anchor="middle"
    font-size="${fontSize}"
    font-weight="400"
    font-family="'Microsoft YaHei UI','Microsoft YaHei','PingFang SC','Noto Sans SC','Segoe UI',sans-serif"
    style="letter-spacing:0.2px"
  >${titleTs}</text>
</svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildPlatformGroupedSections(groups: CatalogGroup[]): Array<{ mode: NativeLibraryKind; title: string; items: CatalogGroup[] }> {
  const orderedModes: NativeLibraryKind[] = ["library", "resource_pool", "installed", "switch", "ps1", "ps2", "ps3", "psp", "3ds", "gba", "nds", "fc", "md"];
  const buckets = new Map<NativeLibraryKind, CatalogGroup[]>();
  for (const mode of orderedModes) {
    buckets.set(mode, []);
  }
  for (const group of Array.isArray(groups) ? groups : []) {
    const mode = resolveCatalogLibraryMode(group);
    if (!buckets.has(mode)) {
      buckets.set(mode, []);
    }
    buckets.get(mode)?.push(group);
  }
  return orderedModes
    .map((mode) => ({
      mode,
      title: getNativeLibraryModeMeta(mode).title,
      items: buckets.get(mode) || [],
    }))
    .filter((section) => section.items.length > 0);
}

function formatProviderLabel(provider: string): string {
  const normalized = String(provider || "").trim().toLowerCase();
  if (normalized === "tianyi") return "天翼云盘";
  if (normalized === "baidu") return "百度网盘";
  if (normalized === "baidu_openapi") return "百度网盘 OpenAPI";
  if (normalized === "alist") return "AList 后端";
  if (normalized === "ctfile") return "CTFile";
  return provider || "-";
}

function inferProviderFromShareUrl(shareUrl: string): string {
  const normalized = String(shareUrl || "").trim();
  if (!normalized) return "";
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    if (host === "cloud.189.cn" || host.endsWith(".cloud.189.cn")) return "tianyi";
    if (host === "pan.baidu.com" || host.endsWith(".pan.baidu.com")) return "baidu";
    if (host === "ctfile.com" || host.endsWith(".ctfile.com")) return "ctfile";
    if (host === "ctfile.qinlili.bid" || host.endsWith(".ctfile.qinlili.bid")) return "ctfile";
  } catch {
    // ignore
  }
  return "";
}

function BaiduApplication({ onSaved }: { onSaved: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [app, setApp] = useState("");
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const result = await setBaiduOpenapiApp({app_key: app.trim(), secret_key: secret.trim()});
      if (result.status !== "success") throw new Error(result.message || "保存失败");
      setExpanded(false);
      onSaved();
      toaster.toast({title:"百度网盘", body:"应用配置已保存，请重新授权"});
    } catch (e: any) {
      toaster.toast({title:"百度网盘", body:e.message});
    } finally { setSecret(""); setSaving(false); }
  };
  return <>
    <PanelSectionRow>
      <ButtonItem layout="below" onClick={() => {setSecret(""); setExpanded(!expanded);}}>
        {expanded ? "取消配置" : "配置百度 OpenAPI 应用"}
      </ButtonItem>
    </PanelSectionRow>
    {expanded && <>
      <PanelSectionRow><TextField label="App Key" value={app} onChange={e => setApp(e.target.value)} /></PanelSectionRow>
      <PanelSectionRow><TextField label="Secret Key" bIsPassword value={secret} onChange={e => setSecret(e.target.value)} /></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={!app.trim() || !secret.trim() || saving} onClick={save}>
        {saving ? "保存中…" : "保存到本机"}
      </ButtonItem></PanelSectionRow>
    </>}
  </>;
}

const BAIDU_OPENAPI_UI_ENABLED = true;
const BAIDU_COMPAT_UI_ENABLED = true;
const BAIDU_ALIST_EXPERIMENT_UI_ENABLED = false;

function maskSettingsSecret(value: string, head = 4, tail = 4): string {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  if (normalized.length <= head + tail) {
    return `${normalized.slice(0, Math.max(1, Math.min(head, normalized.length)))}…`;
  }
  return `${normalized.slice(0, head)}…${normalized.slice(-tail)}`;
}

function getTextFieldValue(eventOrValue: unknown): string {
  if (typeof eventOrValue === "string" || typeof eventOrValue === "number") {
    return String(eventOrValue);
  }
  if (!eventOrValue || typeof eventOrValue !== "object") {
    return "";
  }
  const payload = eventOrValue as {
    value?: unknown;
    detail?: { value?: unknown };
    target?: { value?: unknown };
    currentTarget?: { value?: unknown };
  };
  return String(payload.currentTarget?.value ?? payload.target?.value ?? payload.detail?.value ?? payload.value ?? "");
}

function formatCompatToolLabel(toolName: string): string {
  const normalized = String(toolName || "").trim();
  if (!normalized) return "";
  const lowered = normalized.toLowerCase().replace(/_/g, "-");
  if (lowered === "proton") return "Proton";
  if (lowered === "proton-experimental") return "Proton Experimental";
  if (lowered === "proton-hotfix") return "Proton Hotfix";
  if (lowered === "proton-stable") return "Proton Stable";

  const matched = normalized.match(/^proton[-_](\d+)(?:[._-](\d+))?(.*)$/i);
  if (matched) {
    const major = String(matched[1] || "").trim();
    const minor = String(matched[2] || "").trim();
    const suffix = String(matched[3] || "")
      .replace(/[_-]+/g, " ")
      .trim();
    return `Proton ${major}${minor ? `.${minor}` : ""}${suffix ? ` ${suffix}` : ""}`;
  }
  return normalized.replace(/_/g, " ");
}

function isSwitchCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "switch";
}

function isPs1CatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "ps1";
}

function isPs2CatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "ps2";
}

function isPs3CatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "ps3";
}

function isPspCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "psp";
}

function is3dsCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "3ds";
}

function isGbaCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "gba";
}

function isNdsCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "nds";
}

function isMdCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "md";
}

function isFcCatalogGroup(item: Partial<CatalogItem> | null | undefined): boolean {
  return resolveCatalogLibraryMode(item) === "fc";
}

function canBrowseCatalogItemWithoutShareUrl(item: Partial<CatalogItem> | null | undefined): boolean {
  const mode = resolveCatalogLibraryMode(item);
  return mode === "3ds" || mode === "fc" || mode === "arcade";
}

function resolveCatalogLibraryMode(item: Partial<CatalogItem> | null | undefined): NativeLibraryKind {
  const platform = String(item?.platform || "")
    .trim()
    .toLowerCase();
  if (platform === "arcade" || platform === "mame") return "arcade";
  if (platform === "ps1") return "ps1";
  if (platform === "ps2") return "ps2";
  if (platform === "ps3") return "ps3";
  if (platform === "psp") return "psp";
  if (platform === "3ds" || platform === "n3ds" || platform === "new3ds" || platform === "new-3ds") return "3ds";
  if (platform === "gba") return "gba";
  if (platform === "nds") return "nds";
  if (platform === "fc" || platform === "nes") return "fc";
  if (platform === "md" || platform === "genesis" || platform === "megadrive" || platform === "mega-drive") return "md";
  if (platform) return platform === "ns" || platform === "switch" ? "switch" : "library";
  const categoryParent = String(item?.category_parent || "")
    .trim()
    .toLowerCase();
  if (categoryParent === "arcade" || categoryParent === "mame" || categoryParent === "5") return "arcade";
  if (categoryParent === "ps1") return "ps1";
  if (categoryParent === "ps2") return "ps2";
  if (categoryParent === "ps3") return "ps3";
  if (categoryParent === "psp") return "psp";
  if (categoryParent === "3ds" || categoryParent === "n3ds" || categoryParent === "new3ds" || categoryParent === "new-3ds") return "3ds";
  if (categoryParent === "gba") return "gba";
  if (categoryParent === "nds") return "nds";
  if (categoryParent === "fc") return "fc";
  if (categoryParent === "md" || categoryParent === "genesis" || categoryParent === "megadrive" || categoryParent === "mega-drive") return "md";
  return categoryParent === "527" ? "switch" : "library";
}

function isPersistableEmulatorLibraryMode(mode: string): mode is EmulatorLibraryKind {
  return (
    mode === "switch" ||
    mode === "ps1" ||
    mode === "ps2" ||
    mode === "ps3" ||
    mode === "psp" ||
    mode === "3ds" ||
    mode === "gba" ||
    mode === "nds" ||
    mode === "fc" ||
    mode === "md" ||
    mode === "arcade"
  );
}

function shouldPersistCatalogCoverItem(item: (Partial<CatalogItem> & { group_key?: string }) | null | undefined): boolean {
  return isPersistableEmulatorLibraryMode(resolveCatalogLibraryMode(item));
}

function loadPersistentEmulatorLibraryCoverCache(): { coverMap: Record<string, CatalogCoverData>; keys: string[] } {
  if (typeof window === "undefined") return { coverMap: {}, keys: [] };
  try {
    const stored = window.localStorage?.getItem(EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY);
    if (!stored) return { coverMap: {}, keys: [] };
    const parsed = JSON.parse(stored) as Partial<PersistentEmulatorLibraryCoverCachePayload> | null;
    if (!parsed || typeof parsed !== "object") return { coverMap: {}, keys: [] };
    if (Number(parsed.version || 0) !== EMULATOR_LIBRARY_COVER_CACHE_VERSION) {
      window.localStorage?.removeItem(EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY);
      return { coverMap: {}, keys: [] };
    }

    const now = Date.now();
    const entries = parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {};
    const coverMap: Record<string, CatalogCoverData> = {};
    const keys: string[] = [];

    Object.entries(entries).forEach(([cacheKey, rawValue]) => {
      const normalizedKey = String(cacheKey || "").trim();
      if (!normalizedKey || !rawValue || typeof rawValue !== "object") return;
      const updatedAt = Number((rawValue as PersistentEmulatorLibraryCoverCacheEntry).updated_at || 0);
      if (!updatedAt || now - updatedAt > EMULATOR_LIBRARY_COVER_CACHE_TTL_MS) return;

      const normalized: CatalogCoverData = {
        cover_url: String((rawValue as PersistentEmulatorLibraryCoverCacheEntry).cover_url || "").trim(),
        square_cover_url: String((rawValue as PersistentEmulatorLibraryCoverCacheEntry).square_cover_url || "").trim(),
        source: String((rawValue as PersistentEmulatorLibraryCoverCacheEntry).source || "").trim(),
        matched_title: String((rawValue as PersistentEmulatorLibraryCoverCacheEntry).matched_title || "").trim(),
        app_id: Number((rawValue as PersistentEmulatorLibraryCoverCacheEntry).app_id || 0),
        protondb_tier: String((rawValue as PersistentEmulatorLibraryCoverCacheEntry).protondb_tier || "").trim(),
        cached: Boolean((rawValue as PersistentEmulatorLibraryCoverCacheEntry).cached),
      };

      if (!hasPositiveCatalogCoverData(normalized)) return;
      coverMap[normalizedKey] = normalized;
      keys.push(normalizedKey);
    });

    return { coverMap, keys };
  } catch {
    return { coverMap: {}, keys: [] };
  }
}

function persistEmulatorLibraryCoverCache(
  coverMap: Record<string, CatalogCoverData>,
  persistedKeys: Record<string, boolean>,
): void {
  if (typeof window === "undefined") return;
  try {
    const uniqueKeys = Object.keys(persistedKeys).filter(Boolean);
    if (uniqueKeys.length <= 0) {
      window.localStorage?.removeItem(EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY);
      return;
    }

    const now = Date.now();
    const nextEntries: Record<string, PersistentEmulatorLibraryCoverCacheEntry> = {};

    uniqueKeys
      .slice(-EMULATOR_LIBRARY_COVER_CACHE_MAX_ENTRIES)
      .forEach((cacheKey) => {
        const data = coverMap[cacheKey];
        if (!data || !hasPositiveCatalogCoverData(data)) return;
        nextEntries[cacheKey] = {
          cover_url: String(data.cover_url || "").trim(),
          square_cover_url: String(data.square_cover_url || "").trim(),
          source: String(data.source || "").trim(),
          matched_title: String(data.matched_title || "").trim(),
          app_id: Number(data.app_id || 0),
          protondb_tier: String(data.protondb_tier || "").trim(),
          cached: Boolean(data.cached),
          updated_at: now,
        };
      });

    if (Object.keys(nextEntries).length <= 0) {
      window.localStorage?.removeItem(EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY);
      return;
    }

    const payload: PersistentEmulatorLibraryCoverCachePayload = {
      version: EMULATOR_LIBRARY_COVER_CACHE_VERSION,
      entries: nextEntries,
    };
    window.localStorage?.setItem(EMULATOR_LIBRARY_COVER_CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore persistence failures
  }
}

function buildCatalogShareUrl(item: Partial<CatalogItem> | null | undefined): string {
  const shareUrl = String(item?.down_url || "").trim();
  const password = String(item?.pwd || "").trim();
  if (!shareUrl || !password || /(?:[?&#]|^)pwd=/i.test(shareUrl)) return shareUrl;
  const joiner = shareUrl.includes("?") ? "&" : "?";
  return `${shareUrl}${joiner}pwd=${encodeURIComponent(password)}`;
}

function buildPlayLaterCatalogSnapshot(
  item: Partial<CatalogItem> | null | undefined,
  cover?: CatalogCoverData | null,
): Partial<CatalogItem> | null {
  if (!item || typeof item !== "object") return null;
  const sizeBytesValue = Number(item.size_bytes || 0);
  const installSizeBytesValue = Number(item.install_size_bytes || 0);
  const appIdValue = Number(item.app_id || cover?.app_id || 0);
  const normalized: Partial<CatalogItem> = {
    game_id: String(item.game_id || "").trim(),
    title: String(item.title || "").trim(),
    title_zh: String(item.title_zh || "").trim(),
    title_en: String(item.title_en || "").trim(),
    version: String(item.version || "").trim(),
    file_name: String(item.file_name || "").trim(),
    platform: String(item.platform || "").trim(),
    category_parent: String(item.category_parent || "").trim(),
    categories: String(item.categories || "").trim(),
    down_url: String(item.down_url || "").trim(),
    pwd: String(item.pwd || "").trim(),
    openpath: String(item.openpath || item.open_path || "").trim(),
    open_path: String(item.open_path || item.openpath || "").trim(),
    size_bytes: Number.isFinite(sizeBytesValue) ? Math.max(0, sizeBytesValue) : 0,
    size_text: String(item.size_text || "").trim(),
    install_size_bytes: Number.isFinite(installSizeBytesValue) ? Math.max(0, installSizeBytesValue) : 0,
    install_size_text: String(item.install_size_text || "").trim(),
    app_id: Number.isFinite(appIdValue) ? Math.max(0, appIdValue) : 0,
    cover_url: String(item.cover_url || cover?.cover_url || "").trim(),
    square_cover_url: String(item.square_cover_url || cover?.square_cover_url || "").trim(),
    cover: String(item.cover || "").trim(),
    image_url: String(item.image_url || "").trim(),
    image: String(item.image || "").trim(),
    pic_url: String(item.pic_url || "").trim(),
    pic: String(item.pic || "").trim(),
    thumbnail: String(item.thumbnail || "").trim(),
    poster: String(item.poster || "").trim(),
    proxy_cover_url: String(item.proxy_cover_url || "").trim(),
    proxy_square_cover_url: String(item.proxy_square_cover_url || "").trim(),
    remote_cover_url: String(item.remote_cover_url || "").trim(),
    remote_square_cover_url: String(item.remote_square_cover_url || "").trim(),
    display_cover_url: String(item.display_cover_url || "").trim(),
    preview_cover_url: String(item.preview_cover_url || "").trim(),
    cover_candidates: Array.isArray(item.cover_candidates)
      ? item.cover_candidates.map((candidate) => String(candidate || "").trim()).filter(Boolean)
      : [],
  };
  if (!normalized.cover_url && cover?.cover_url) normalized.cover_url = String(cover.cover_url || "").trim();
  if (!normalized.square_cover_url && cover?.square_cover_url) normalized.square_cover_url = String(cover.square_cover_url || "").trim();
  if ((!normalized.down_url && !canBrowseCatalogItemWithoutShareUrl(normalized)) || (!normalized.game_id && !normalized.title)) return null;
  return normalized;
}

function buildCatalogSearchHaystack(item: Partial<CatalogItem> | null | undefined): string {
  const segments = [
    String(item?.title || "").trim(),
    String(item?.title_zh || "").trim(),
    String(item?.title_en || "").trim(),
    String(item?.version || "").trim(),
    String(item?.file_name || "").trim(),
    String(item?.categories || "").trim(),
  ].filter(Boolean);
  return segments.join("\n").toLowerCase();
}

function filterCatalogGroupsByQuery(groups: CatalogGroup[], query: string): CatalogGroup[] {
  const normalizedQuery = String(query || "")
    .trim()
    .toLowerCase();
  if (!normalizedQuery) return [...(Array.isArray(groups) ? groups : [])];
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [...(Array.isArray(groups) ? groups : [])];
  return [...(Array.isArray(groups) ? groups : [])].filter((group) => {
    const variants = Array.isArray(group.variants) && group.variants.length > 0 ? group.variants : [group];
    const haystacks = variants.map((variant) => buildCatalogSearchHaystack(variant));
    haystacks.push(buildCatalogSearchHaystack(group));
    return tokens.every((token) => haystacks.some((haystack) => haystack.includes(token)));
  });
}

function catalogCoverCacheKey(item: (Partial<CatalogItem> & { group_key?: string }) | null | undefined): string {
  const direct = String(item?.group_key || "").trim();
  if (direct) return direct;
  const gameId = String(item?.game_id || "").trim();
  if (gameId) return gameId;
  return String(item?.title || "").trim();
}

function NativeLibraryInstallModal(props: {
  group: CatalogGroup;
  cover?: CatalogCoverData | null;
  proxyBaseUrl?: string;
  settings: SettingsState;
  switchStatus: SwitchEmulatorStatusData & { loaded: boolean };
  ps1Status: SwitchEmulatorStatusData & { loaded: boolean };
  ps2Status: SwitchEmulatorStatusData & { loaded: boolean };
  ps3Status: SwitchEmulatorStatusData & { loaded: boolean };
  pspStatus: SwitchEmulatorStatusData & { loaded: boolean };
  threedsStatus: SwitchEmulatorStatusData & { loaded: boolean };
  fcStatus: SwitchEmulatorStatusData & { loaded: boolean };
  mdStatus: SwitchEmulatorStatusData & { loaded: boolean };
  gbaStatus: SwitchEmulatorStatusData & { loaded: boolean };
  ndsStatus: SwitchEmulatorStatusData & { loaded: boolean };
  onSubmitted?: () => void;
  closeModal?: () => void;
}) {
  const variants = useMemo(
    () => sortCatalogVariants(Array.isArray(props.group.variants) && props.group.variants.length > 0 ? props.group.variants : [props.group]),
    [props.group],
  );
  const isMultiDiscBundle = useMemo(() => {
    const discCount = Math.max(0, Number(props.group?.disc_count || 0));
    const relatedGameCount = Array.isArray(props.group?.related_game_ids) ? props.group.related_game_ids.length : 0;
    return discCount > 1 || relatedGameCount > 1;
  }, [props.group]);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number>(0);
  const [plan, setPlan] = useState<InstallPlanData | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [savingPlayLater, setSavingPlayLater] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [resolvedSwitchStatus, setResolvedSwitchStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.switchStatus);
  const [resolvedPs1Status, setResolvedPs1Status] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.ps1Status);
  const [resolvedPs2Status, setResolvedPs2Status] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.ps2Status);
  const [resolvedPs3Status, setResolvedPs3Status] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.ps3Status);
  const [resolvedPspStatus, setResolvedPspStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.pspStatus);
  const [resolvedThreedsStatus, setResolvedThreedsStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.threedsStatus);
  const [resolvedFcStatus, setResolvedFcStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.fcStatus);
  const [resolvedMdStatus, setResolvedMdStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.mdStatus);
  const [resolvedGbaStatus, setResolvedGbaStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.gbaStatus);
  const [resolvedNdsStatus, setResolvedNdsStatus] = useState<SwitchEmulatorStatusData & { loaded: boolean }>(props.ndsStatus);

  const selectedVariant = variants[selectedVariantIndex] || variants[0] || props.group;
  const modalMode: NativeLibraryKind = resolveCatalogLibraryMode(selectedVariant);
  const effectiveSwitchStatus = resolvedSwitchStatus;
  const effectivePs1Status = resolvedPs1Status;
  const effectivePs2Status = resolvedPs2Status;
  const effectivePs3Status = resolvedPs3Status;
  const effectivePspStatus = resolvedPspStatus;
  const effectiveThreedsStatus = resolvedThreedsStatus;
  const effectiveFcStatus = resolvedFcStatus;
  const effectiveMdStatus = resolvedMdStatus;
  const effectiveGbaStatus = resolvedGbaStatus;
  const effectiveNdsStatus = resolvedNdsStatus;
  const fallbackCover = useMemo(
    () => buildLibraryPlaceholderCover(selectedVariant, modalMode, "portrait"),
    [modalMode, selectedVariant],
  );
  const coverCandidates = useMemo(() => {
    const candidates = buildPreferredCoverCandidates(selectedVariant, props.cover || null, props.proxyBaseUrl || "");
    candidates.push(fallbackCover);
    return candidates.filter(Boolean);
  }, [fallbackCover, props.cover, props.proxyBaseUrl, selectedVariant]);
  const previewCover = useMemo(
    () => buildReliableCatalogPreviewCover(selectedVariant, props.cover || null, fallbackCover, props.proxyBaseUrl || ""),
    [fallbackCover, props.cover, props.proxyBaseUrl, selectedVariant],
  );
  const [coverIndex, setCoverIndex] = useState<number>(0);
  const installActionButtonRefs = useRef<Array<HTMLDivElement | null>>([]);
  const currentCover = coverCandidates[Math.min(coverIndex, Math.max(coverCandidates.length - 1, 0))] || fallbackCover;
  const [loadedCover, setLoadedCover] = useState<string>(currentCover === fallbackCover ? currentCover : "");
  const versionMeta = useMemo(() => extractCatalogVariantVersionMeta(selectedVariant), [selectedVariant]);
  const selectedVariantShareUrl = useMemo(() => buildCatalogShareUrl(selectedVariant), [selectedVariant]);
  const selectedVariantIs3ds = modalMode === "3ds";
  const selectedVariantHasShareUrl = useMemo(
    () => Boolean(String(selectedVariant?.down_url || "").trim()),
    [selectedVariant],
  );
  const selectedVariantPlayLaterId = useMemo(
    () => String(selectedVariant?.play_later_id || props.group?.play_later_id || "").trim(),
    [props.group, selectedVariant],
  );
  const providerLabel = useMemo(() => {
    const provider = String(plan?.provider || "").trim() || inferProviderFromShareUrl(selectedVariantShareUrl);
    const label = formatProviderLabel(provider);
    return label && label !== "-" ? label : "";
  }, [plan?.provider, selectedVariantShareUrl]);
  const platformLabel = getNativeLibraryModeMeta(modalMode).platformLabel;
  const installSteamAppId = Math.max(0, Number(props.cover?.app_id || selectedVariant?.app_id || 0));
  const fallbackDownloadBytes = Math.max(0, Number(selectedVariant?.size_bytes || 0));
  const fallbackInstallBytes = Math.max(0, Number(selectedVariant?.install_size_bytes || 0));
  const fallbackDownloadHuman = String(selectedVariant?.size_text || "").trim();
  const fallbackInstallHuman = String(selectedVariant?.install_size_text || "").trim();
  const planDownloadBytes = Math.max(0, Number(plan?.required_download_bytes || 0)) || fallbackDownloadBytes;
  const planInstallBytes = Math.max(0, Number(plan?.required_install_bytes || 0)) || fallbackInstallBytes || planDownloadBytes;
  const planDownloadHuman = String(plan?.required_download_human || "").trim() || fallbackDownloadHuman || formatBytes(planDownloadBytes);
  const planInstallHuman = String(plan?.required_install_human || "").trim() || fallbackInstallHuman || formatBytes(planInstallBytes);
  const selectedTitles = useMemo(() => splitCatalogDisplayTitles(selectedVariant), [selectedVariant]);
  const modalPrimaryTitle = String(selectedTitles.titleZh || selectedTitles.titleDisplay || props.group.title || "安装资源").trim();
  const modalSecondaryTitle = String(selectedTitles.titleEn || "").trim();
  const [playLaterItemId, setPlayLaterItemId] = useState<string>(selectedVariantPlayLaterId);
  const playLaterActive = playLaterItemId.length > 0;
  const isResourcePoolEntry = useMemo(
    () => String(selectedVariant?.game_id || "").trim().startsWith("qqdocs:"),
    [selectedVariant],
  );
  const [resourceReactionState, setResourceReactionState] = useState<ResourcePoolReactionStateData | null>(null);
  const [loadingResourceReaction, setLoadingResourceReaction] = useState<boolean>(false);
  const [submittingResourceReaction, setSubmittingResourceReaction] = useState<boolean>(false);

  useEffect(() => {
    setCoverIndex(0);
  }, [coverCandidates]);

  useEffect(() => {
    maybeReportLibraryCoverDebug("modal_seed", selectedVariant, coverCandidates, currentCover, coverIndex, {
      proxy_base_url: String(props.proxyBaseUrl || "").trim(),
      fallback_cover: fallbackCover,
    });
  }, [coverCandidates, coverIndex, currentCover, fallbackCover, props.proxyBaseUrl, selectedVariant]);

  useEffect(() => {
    setPlayLaterItemId(selectedVariantPlayLaterId);
  }, [selectedVariantPlayLaterId]);

  useEffect(() => {
    let alive = true;
    if (!isResourcePoolEntry) {
      setResourceReactionState(null);
      setLoadingResourceReaction(false);
      return () => {
        alive = false;
      };
    }

    setLoadingResourceReaction(true);
    void (async () => {
      try {
        let result;
        try {
          result = await getTianyiResourcePoolReactionState({
            game_id: String(selectedVariant?.game_id || ""),
          });
        } catch (error) {
          const reloaded = await maybeReloadFreedeckBackendForReactionCall(error).catch(() => false);
          if (!reloaded) throw error;
          result = await getTianyiResourcePoolReactionState({
            game_id: String(selectedVariant?.game_id || ""),
          });
        }
        if (!alive) return;
        if (result.status !== "success") {
          throw new Error(result.message || "读取点赞状态失败");
        }
        setResourceReactionState(result.data || null);
      } catch (error) {
        if (!alive) return;
        setResourceReactionState({
          game_id: String(selectedVariant?.game_id || ""),
          count: 0,
          liked: false,
          can_react: false,
          login_ok: false,
          message: isMissingResourceReactionCallableError(error)
            ? getResourceReactionBackendMismatchMessage()
            : getErrorMessage(error),
        });
      } finally {
        if (alive) setLoadingResourceReaction(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isResourcePoolEntry, selectedVariant]);

  useEffect(() => {
    setResolvedSwitchStatus(props.switchStatus);
  }, [props.switchStatus]);

  useEffect(() => {
    setResolvedPs1Status(props.ps1Status);
  }, [props.ps1Status]);

  useEffect(() => {
    setResolvedPs2Status(props.ps2Status);
  }, [props.ps2Status]);

  useEffect(() => {
    setResolvedPs3Status(props.ps3Status);
  }, [props.ps3Status]);

  useEffect(() => {
    setResolvedPspStatus(props.pspStatus);
  }, [props.pspStatus]);

  useEffect(() => {
    setResolvedThreedsStatus(props.threedsStatus);
  }, [props.threedsStatus]);

  useEffect(() => {
    setResolvedFcStatus(props.fcStatus);
  }, [props.fcStatus]);

  useEffect(() => {
    setResolvedMdStatus(props.mdStatus);
  }, [props.mdStatus]);

  useEffect(() => {
    setResolvedGbaStatus(props.gbaStatus);
  }, [props.gbaStatus]);

  useEffect(() => {
    setResolvedNdsStatus(props.ndsStatus);
  }, [props.ndsStatus]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (isSwitchCatalogGroup(selectedVariant)) {
          const result = await getSwitchEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedSwitchStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isPs1CatalogGroup(selectedVariant)) {
          const result = await getPs1EmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedPs1Status({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isPs2CatalogGroup(selectedVariant)) {
          const result = await getPs2EmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedPs2Status({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isPs3CatalogGroup(selectedVariant)) {
          const result = await getPs3EmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedPs3Status({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isPspCatalogGroup(selectedVariant)) {
          const result = await getPspEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedPspStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (is3dsCatalogGroup(selectedVariant)) {
          const result = await get3dsEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedThreedsStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isGbaCatalogGroup(selectedVariant)) {
          const result = await getGbaEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedGbaStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isFcCatalogGroup(selectedVariant)) {
          const result = await getFcEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedFcStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isMdCatalogGroup(selectedVariant)) {
          const result = await getMdEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedMdStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
          return;
        }
        if (isNdsCatalogGroup(selectedVariant)) {
          const result = await getNdsEmulatorStatus();
          if (!alive || result.status !== "success") return;
          setResolvedNdsStatus({
            installed: Boolean(result.data?.installed),
            exe_path: String(result.data?.exe_path || ""),
            message: String(result.data?.message || ""),
            loaded: true,
          });
        }
      } catch (error) {
        if (!alive) return;
        const message = String(error);
        if (isSwitchCatalogGroup(selectedVariant)) {
          setResolvedSwitchStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isPs1CatalogGroup(selectedVariant)) {
          setResolvedPs1Status((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isPs2CatalogGroup(selectedVariant)) {
          setResolvedPs2Status((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isPs3CatalogGroup(selectedVariant)) {
          setResolvedPs3Status((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isPspCatalogGroup(selectedVariant)) {
          setResolvedPspStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (is3dsCatalogGroup(selectedVariant)) {
          setResolvedThreedsStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isGbaCatalogGroup(selectedVariant)) {
          setResolvedGbaStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isFcCatalogGroup(selectedVariant)) {
          setResolvedFcStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isMdCatalogGroup(selectedVariant)) {
          setResolvedMdStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        } else if (isNdsCatalogGroup(selectedVariant)) {
          setResolvedNdsStatus((current) =>
            current.installed ? { ...current, loaded: true } : { ...EMPTY_SWITCH_EMULATOR_STATUS, loaded: true, message },
          );
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [selectedVariant]);

  useEffect(() => {
    if (currentCover === fallbackCover) {
      setLoadedCover(currentCover);
      return;
    }
    setLoadedCover((prev) => (prev === currentCover ? prev : ""));
  }, [currentCover, fallbackCover]);

  const variantOptions = useMemo(
    () => {
      if (isMultiDiscBundle) return [];
      return variants.map((item, index) => {
        const versionMeta = extractCatalogVariantVersionMeta(item);
        const labelParts = [buildCatalogVariantLabel(item)];
        const versionLabel = versionMeta.raw || versionMeta.badgeText;
        if (versionLabel) labelParts.push(versionLabel);
        if (item.size_text) labelParts.push(String(item.size_text || "").trim());
        return {
          data: index,
          label: labelParts.filter(Boolean).join(" · "),
        };
      });
    },
    [isMultiDiscBundle, variants],
  );

  useEffect(() => {
    let alive = true;
    setLoadingPlan(true);
    setErrorMessage("");
    setPlan(null);

    if (!selectedVariantHasShareUrl) {
      setLoadingPlan(false);
      setErrorMessage(
        selectedVariantIs3ds
          ? "当前 3DS 条目暂未补充下载链接，现阶段仅支持浏览目录与封面。"
          : `当前 ${platformLabel} 条目缺少可用下载链接，暂时不能安装。`,
      );
      return () => {
        alive = false;
      };
    }

    void (async () => {
      try {
        const result = await prepareTianyiInstall({
          game_id: String(selectedVariant?.game_id || ""),
          share_url: selectedVariantShareUrl,
          steam_app_id: installSteamAppId,
          download_dir: String(props.settings.download_dir || ""),
          install_dir: String(props.settings.install_dir || ""),
        });
        if (!alive) return;
        if (result.status !== "success") {
          throw new Error(result.message || "生成安装计划失败");
        }
        setPlan(result.data || null);
      } catch (error) {
        if (!alive) return;
        setErrorMessage(String(error));
      } finally {
        if (alive) setLoadingPlan(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [installSteamAppId, platformLabel, props.settings.download_dir, props.settings.install_dir, selectedVariant, selectedVariantHasShareUrl, selectedVariantIs3ds, selectedVariantShareUrl]);

  const onConfirmInstall = useCallback(async () => {
    if (!plan || submitting) return;
    if (!plan.can_install) {
      toaster.toast({ title: "DeckyStore", body: "当前空间不足，无法创建安装任务" });
      return;
    }

    setSubmitting(true);
    try {
      const fileIds = Array.isArray(plan.files) ? plan.files.map((item) => String(item.file_id || "").trim()).filter(Boolean) : [];
      const result = await startTianyiInstall({
        game_id: String(plan.game_id || selectedVariant?.game_id || ""),
        share_url: String(plan.share_url || selectedVariantShareUrl || ""),
        file_ids: fileIds,
        steam_app_id: Math.max(0, Number(plan.steam_app_id || installSteamAppId || 0)),
        split_count: Number(props.settings.split_count || 16),
        download_dir: String(props.settings.download_dir || ""),
        install_dir: String(props.settings.install_dir || ""),
      });
      if (result.status !== "success") {
        throw new Error(result.message || "创建安装任务失败");
      }
      const notice = String(result.data?.plan?.provider_notice || "").trim();
      toaster.toast({
        title: "DeckyStore",
        body: notice ? `安装任务已创建\n${notice}` : "安装任务已创建，正在下载",
      });
      props.onSubmitted?.();
      props.closeModal?.();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setSubmitting(false);
    }
  }, [installSteamAppId, plan, props, selectedVariant, selectedVariantShareUrl, submitting]);

  const onTogglePlayLater = useCallback(async () => {
    if (savingPlayLater) return;

    setSavingPlayLater(true);
    try {
      if (playLaterItemId) {
        const result = await removeTianyiPlayLaterItem({ item_id: playLaterItemId });
        if (result.status !== "success") {
          throw new Error(result.message || "移除稍后再玩失败");
        }
        const removed = Boolean(result.data?.removed);
        if (!removed) {
          throw new Error(String(result.data?.message || "稍后再玩条目不存在"));
        }
        setPlayLaterItemId("");
        toaster.toast({
          title: "DeckyStore",
          body: String(result.data?.message || "已从稍后再玩移除").trim() || "已从稍后再玩移除",
        });
        return;
      }

      const snapshot = buildPlayLaterCatalogSnapshot(selectedVariant, props.cover || null);
      if (!snapshot) {
        toaster.toast({ title: "DeckyStore", body: "当前条目缺少分享信息，无法加入稍后再玩" });
        return;
      }

      const result = await addTianyiPlayLaterItem({ item: snapshot });
      if (result.status !== "success") {
        throw new Error(result.message || "加入稍后再玩失败");
      }
      const nextItemId = String(((result.data?.item as { play_later_id?: string } | undefined)?.play_later_id || "")).trim();
      if (nextItemId) {
        setPlayLaterItemId(nextItemId);
      }
      const body = String(result.data?.message || "已加入稍后再玩").trim() || "已加入稍后再玩";
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setSavingPlayLater(false);
    }
  }, [playLaterItemId, props.cover, savingPlayLater, selectedVariant]);

  const onToggleResourceReaction = useCallback(async () => {
    if (!isResourcePoolEntry || submittingResourceReaction) return;

    setSubmittingResourceReaction(true);
    try {
      let result;
      try {
        result = await toggleTianyiResourcePoolReaction({
          game_id: String(selectedVariant?.game_id || ""),
        });
      } catch (error) {
        const reloaded = await maybeReloadFreedeckBackendForReactionCall(error).catch(() => false);
        if (!reloaded) throw error;
        result = await toggleTianyiResourcePoolReaction({
          game_id: String(selectedVariant?.game_id || ""),
        });
      }
      if (result.status !== "success") {
        throw new Error(result.message || "资源点赞失败");
      }
      const nextState = result.data || null;
      setResourceReactionState(nextState);
      const body = String(nextState?.message || "").trim();
      if (body) {
        toaster.toast({ title: "DeckyStore", body });
      }
    } catch (error) {
      toaster.toast({
        title: "DeckyStore",
        body: isMissingResourceReactionCallableError(error)
          ? getResourceReactionBackendMismatchMessage()
          : getErrorMessage(error),
      });
    } finally {
      setSubmittingResourceReaction(false);
    }
  }, [isResourcePoolEntry, selectedVariant, submittingResourceReaction]);

  const installDisabled = !plan || !plan.can_install || loadingPlan || submitting;
  const resourceReactionCount = Math.max(0, Number(resourceReactionState?.count || 0));
  const resourceReactionButtonLabel = loadingResourceReaction
    ? "赞…"
    : submittingResourceReaction
      ? "提交中…"
      : resourceReactionState?.liked
        ? `已赞 ${resourceReactionCount}`
        : `点赞 ${resourceReactionCount}`;
  const onInstallActionDirection = useCallback(
    (index: number, button: number) => handleHorizontalGamepadRowNavigation(button, installActionButtonRefs.current, index),
    [],
  );

  return (
    // @ts-ignore ModalRoot is intentionally loosely typed
    <ModalRoot
      onCancel={() => {
        props.closeModal?.();
      }}
      onEscKeypress={() => {
        props.closeModal?.();
      }}
      bDisableBackgroundDismiss={false}
      bHideCloseIcon={true}
    >
      <>
      <style>{`
        .freedeck-install-action-focusable {
          outline: none !important;
          box-shadow: none !important;
          background-image: none !important;
          filter: none !important;
        }
        .freedeck-install-action-focusable .freedeck-install-action-button-shell {
          width: 100%;
          box-sizing: border-box;
          border: 2px solid transparent;
          border-radius: 0;
          transition: border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease;
        }
        .freedeck-install-action-focusable,
        .freedeck-install-action-focusable *,
        .freedeck-install-action-focusable *::before,
        .freedeck-install-action-focusable *::after {
          outline: none !important;
        }
        .freedeck-install-action-focusable .freedeck-install-action-dialog-button,
        .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus,
        .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus-visible,
        .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus-within,
        .freedeck-install-action-focusable button,
        .freedeck-install-action-focusable button:focus,
        .freedeck-install-action-focusable button:focus-visible,
        .freedeck-install-action-focusable [role="button"],
        .freedeck-install-action-focusable [role="button"]:focus,
        .freedeck-install-action-focusable [role="button"]:focus-visible {
          outline: none !important;
          box-shadow: none !important;
          border-radius: 0 !important;
          background-image: none !important;
          filter: none !important;
          transform: none !important;
        }
        .freedeck-install-action-focusable [class*="Focus"],
        .freedeck-install-action-focusable [class*="focus"],
        .freedeck-install-action-focusable [class*="Highlight"],
        .freedeck-install-action-focusable [class*="highlight"] {
          box-shadow: none !important;
          outline: none !important;
          background-image: none !important;
          filter: none !important;
          transform: none !important;
        }
        .freedeck-install-action-focusable:focus,
        .freedeck-install-action-focusable:focus-within {
          outline: none !important;
          box-shadow: none !important;
        }
        .freedeck-install-action-focusable:focus .freedeck-install-action-button-shell,
        .freedeck-install-action-focusable:focus-within .freedeck-install-action-button-shell {
          border-color: rgba(255, 255, 255, 0.92);
          box-shadow: 0 0 0 1px rgba(18, 24, 34, 0.5);
        }
        .freedeck-install-action-focusable .freedeck-install-action-button-shell.is-disabled {
          opacity: 0.82;
        }
        .freedeck-install-action-focusable .freedeck-install-action-dialog-button {
          border-radius: 0 !important;
        }
      `}</style>
      <div
        style={{
          fontSize: "26px",
          lineHeight: 1.15,
          fontWeight: 800,
          color: "#f2f6fb",
          marginBottom: "12px",
          letterSpacing: "0.01em",
        }}
      >
        {modalPrimaryTitle}
      </div>

      {variantOptions.length > 1 ? (
        <DropdownItem
          label="版本"
          rgOptions={variantOptions}
          selectedOption={selectedVariantIndex}
          onChange={(option) => setSelectedVariantIndex(Math.max(0, Number(option?.data || 0)))}
        />
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "156px minmax(0, 1fr)",
          gap: "14px",
          marginTop: variantOptions.length > 1 ? "10px" : "0",
          alignItems: "start",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "156px",
            height: "234px",
            overflow: "hidden",
            borderRadius: "0",
            backgroundColor: "rgba(255,255,255,0.05)",
            backgroundImage:
              previewCover && previewCover !== fallbackCover
                ? `url("${previewCover}"), url("${fallbackCover}")`
                : `url("${fallbackCover}")`,
            backgroundPosition: "center",
            backgroundSize: "cover",
            backgroundRepeat: "no-repeat",
            boxShadow: "0 14px 34px rgba(0,0,0,0.34)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <img
            src={currentCover}
            alt={String(modalPrimaryTitle || modalSecondaryTitle || props.group.title || "游戏封面")}
            referrerPolicy="no-referrer"
            decoding="async"
            onLoad={() => setLoadedCover(currentCover)}
            onError={() => {
              setLoadedCover("");
              maybeReportLibraryCoverDebug("modal_error", selectedVariant, coverCandidates, currentCover, coverIndex, {
                proxy_base_url: String(props.proxyBaseUrl || "").trim(),
                fallback_cover: fallbackCover,
              });
              setCoverIndex((current) => (current >= coverCandidates.length - 1 ? current : current + 1));
            }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              opacity: currentCover === fallbackCover || loadedCover === currentCover ? 1 : 0,
              transition: "opacity 160ms ease",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            minWidth: 0,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            {modalSecondaryTitle ? (
              <div
                style={{
                  fontSize: "13px",
                  lineHeight: 1.35,
                  fontWeight: 500,
                  color: "rgba(236,241,246,0.78)",
                  letterSpacing: "0.02em",
                }}
              >
                {modalSecondaryTitle}
              </div>
            ) : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}>
              <div
                style={{
                  padding: "3px 8px",
                  fontSize: "11px",
                  lineHeight: 1.4,
                  color: "rgba(236,241,246,0.92)",
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
                >
                  {platformLabel}
                </div>
              {isMultiDiscBundle ? (
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    lineHeight: 1.4,
                    color: "rgba(236,241,246,0.96)",
                    background: "rgba(255, 213, 109, 0.12)",
                    border: "1px solid rgba(255, 213, 109, 0.22)",
                  }}
                >
                  {`${Math.max(2, Number(props.group?.disc_count || variants.length || 2))} 盘合集`}
                </div>
              ) : null}
              {providerLabel ? (
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    lineHeight: 1.4,
                    color: "rgba(236,241,246,0.96)",
                    background: "rgba(83, 181, 255, 0.16)",
                    border: "1px solid rgba(83, 181, 255, 0.24)",
                  }}
                >
                  {`云盘：${providerLabel}`}
                </div>
              ) : null}
              {versionMeta.shareUser ? (
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    lineHeight: 1.4,
                    color: "rgba(255, 230, 191, 0.96)",
                    background: "rgba(255, 190, 92, 0.12)",
                    border: "1px solid rgba(255, 190, 92, 0.24)",
                  }}
                >
                  {`分享：${versionMeta.shareUser}`}
                </div>
              ) : null}
              {versionMeta.badgeText ? (
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    lineHeight: 1.4,
                    color: "rgba(236,241,246,0.92)",
                    background: "rgba(98, 169, 255, 0.14)",
                    border: "1px solid rgba(98, 169, 255, 0.24)",
                  }}
                >
                  {versionMeta.versionToken ? versionMeta.badgeText : `版本：${versionMeta.badgeText}`}
                </div>
              ) : null}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              minWidth: 0,
            }}
          >
            {effectiveSwitchStatus.loaded && !effectiveSwitchStatus.installed && isSwitchCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(255, 169, 77, 0.14)",
                  border: "1px solid rgba(255, 169, 77, 0.26)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#ffd8aa",
                }}
              >
                未检测到 Switch 模拟器，建议先完成模拟器和密钥安装。
              </div>
            ) : null}

            {effectivePs1Status.loaded && !effectivePs1Status.installed && isPs1CatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(98, 169, 255, 0.14)",
                  border: "1px solid rgba(98, 169, 255, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#d6e8ff",
                }}
              >
                未检测到 PS1 模拟器，建议先完成 DuckStation 安装后再导入 Steam。
              </div>
            ) : null}

            {effectivePs2Status.loaded && !effectivePs2Status.installed && isPs2CatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(90, 144, 255, 0.14)",
                  border: "1px solid rgba(90, 144, 255, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#d6e6ff",
                }}
              >
                未检测到 PS2 模拟器，建议先完成 PCSX2 安装后再导入 Steam。
              </div>
            ) : null}

            {effectivePs3Status.loaded && !effectivePs3Status.installed && isPs3CatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(177, 106, 255, 0.14)",
                  border: "1px solid rgba(177, 106, 255, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#ecd9ff",
                }}
              >
                未检测到 PS3 模拟器，建议先完成 RPCS3 安装后再导入 Steam。
              </div>
            ) : null}

            {effectivePspStatus.loaded && !effectivePspStatus.installed && isPspCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(255, 170, 96, 0.14)",
                  border: "1px solid rgba(255, 170, 96, 0.26)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#ffe2c4",
                }}
              >
                未检测到 PSP 模拟器，建议先完成 PPSSPP 安装后再导入 Steam。
              </div>
            ) : null}

            {effectiveThreedsStatus.loaded && !effectiveThreedsStatus.installed && is3dsCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(111, 205, 255, 0.14)",
                  border: "1px solid rgba(111, 205, 255, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#daf5ff",
                }}
              >
                未检测到 3DS 模拟器，建议先完成 Lime3DS 安装后再导入 Steam。
              </div>
            ) : null}

            {effectiveGbaStatus.loaded && !effectiveGbaStatus.installed && isGbaCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(137, 201, 92, 0.14)",
                  border: "1px solid rgba(137, 201, 92, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#dff6c8",
                }}
              >
                未检测到 GBA 模拟器，建议先完成 mGBA 安装后再导入 Steam。
              </div>
            ) : null}

            {effectiveFcStatus.loaded && !effectiveFcStatus.installed && isFcCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(255, 123, 107, 0.14)",
                  border: "1px solid rgba(255, 123, 107, 0.24)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#ffd8d2",
                }}
              >
                未检测到 FC 模拟器，建议先完成 Nestopia 安装后再导入 Steam。
              </div>
            ) : null}

            {effectiveMdStatus.loaded && !effectiveMdStatus.installed && isMdCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(84, 158, 255, 0.14)",
                  border: "1px solid rgba(84, 158, 255, 0.26)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#d9e9ff",
                }}
              >
                未检测到 MD 模拟器，建议先完成 BlastEm 安装后再导入 Steam。
              </div>
            ) : null}

            {effectiveNdsStatus.loaded && !effectiveNdsStatus.installed && isNdsCatalogGroup(selectedVariant) ? (
              <div
                style={{
                  padding: "10px 12px",
                  background: "rgba(87, 177, 152, 0.14)",
                  border: "1px solid rgba(87, 177, 152, 0.26)",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#d7fff0",
                }}
              >
                未检测到 NDS 模拟器，建议先完成 melonDS 安装后再导入 Steam。
              </div>
            ) : null}

            {loadingPlan ? (
              <FreedeckLoadingIndicator text="正在生成安装计划..." minHeight={150} padding="10px 0" />
            ) : (
              <div
                style={{
                  minHeight: "150px",
                  display: "grid",
                  gap: "10px",
                  alignContent: "start",
                }}
              >
              <div
                style={{
                  minHeight: "16px",
                  fontSize: "11px",
                  lineHeight: 1.45,
                  color: "rgba(236,241,246,0.68)",
                  visibility: plan?.file_count || isMultiDiscBundle ? "visible" : "hidden",
                }}
              >
                  {isMultiDiscBundle
                    ? `将整组下载并安装 ${Math.max(2, Number(props.group?.disc_count || variants.length || 2))} 张光盘`
                    : `${Math.max(0, Number(plan?.file_count || 0))} 个文件将被加入下载任务`}
                </div>
                {errorMessage ? (
                  <div
                    style={{
                      padding: "10px 12px",
                      background: "rgba(255, 108, 108, 0.12)",
                      border: "1px solid rgba(255, 108, 108, 0.22)",
                      fontSize: "12px",
                      lineHeight: 1.5,
                      color: "#ffb8b8",
                    }}
                  >
                    {errorMessage}
                  </div>
                ) : plan ? (
                  <>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "10px",
                        padding: "10px 12px",
                        background: "rgba(255,255,255,0.045)",
                        border: "1px solid rgba(255,255,255,0.07)",
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gap: "4px",
                          alignItems: "start",
                          minWidth: 0,
                        }}
                      >
                        <div style={{ fontSize: "11px", lineHeight: 1.5, color: "rgba(236,241,246,0.58)" }}>下载</div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            justifyContent: "space-between",
                            gap: "10px",
                          }}
                        >
                          <div style={{ fontSize: "13px", lineHeight: 1.45, color: "#eef4fa", fontWeight: 700 }}>
                            {planDownloadHuman}
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              lineHeight: 1.4,
                              color: plan.download_dir_ok ? "#bfe7c9" : "#ffb0b0",
                              textAlign: "right",
                            }}
                          >
                            {`可用 ${plan.free_download_human || formatBytes(plan.free_download_bytes || 0)}`}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gap: "4px",
                          alignItems: "start",
                          minWidth: 0,
                        }}
                      >
                        <div style={{ fontSize: "11px", lineHeight: 1.5, color: "rgba(236,241,246,0.58)" }}>安装</div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            justifyContent: "space-between",
                            gap: "10px",
                          }}
                        >
                          <div style={{ fontSize: "13px", lineHeight: 1.45, color: "#eef4fa", fontWeight: 700 }}>
                            {planInstallHuman}
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              lineHeight: 1.4,
                              color: plan.install_dir_ok ? "#bfe7c9" : "#ffb0b0",
                              textAlign: "right",
                            }}
                          >
                            {`可用 ${plan.free_install_human || formatBytes(plan.free_install_bytes || 0)}`}
                          </div>
                        </div>
                      </div>
                    </div>

                    {!plan.can_install ? (
                      <div
                        style={{
                          padding: "8px 10px",
                          background: "rgba(255, 108, 108, 0.12)",
                          border: "1px solid rgba(255, 108, 108, 0.22)",
                          fontSize: "12px",
                          lineHeight: 1.5,
                          color: "#ffb0b0",
                        }}
                      >
                        空间不足，请先调整下载目录或安装目录。
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: "8px 10px",
                          background: "rgba(120, 214, 148, 0.08)",
                          border: "1px solid rgba(120, 214, 148, 0.16)",
                          fontSize: "12px",
                          lineHeight: 1.5,
                          color: "rgba(191, 231, 201, 0.94)",
                        }}
                      >
                        空间检查通过，确认后开始安装。
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    style={{
                      padding: "10px 12px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.06)",
                      fontSize: "12px",
                      lineHeight: 1.5,
                      color: "rgba(236,241,246,0.7)",
                    }}
                  >
                    暂无可用安装计划。
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "stretch",
              gap: "12px",
              marginTop: "8px",
            }}
          >
            <HorizontalNavButton
              label={submitting ? "创建中..." : "开始安装"}
              disabled={installDisabled}
              onClick={() => {
                void onConfirmInstall();
              }}
              onDirection={(button) => onInstallActionDirection(0, button)}
              buttonRef={(node) => {
                installActionButtonRefs.current[0] = node;
              }}
              flex="1 1 0"
              minHeight="46px"
            />

            <HorizontalNavButton
              label="取消"
              onClick={() => {
                props.closeModal?.();
              }}
              onDirection={(button) => onInstallActionDirection(1, button)}
              buttonRef={(node) => {
                installActionButtonRefs.current[1] = node;
              }}
              flex="1 1 0"
              minHeight="46px"
            />

            {isResourcePoolEntry ? (
              <HorizontalNavButton
                label={resourceReactionButtonLabel}
                disabled={loadingResourceReaction || submittingResourceReaction}
                onClick={() => {
                  void onToggleResourceReaction();
                }}
                onDirection={(button) => onInstallActionDirection(2, button)}
                buttonRef={(node) => {
                  installActionButtonRefs.current[2] = node;
                }}
                flex="1 1 0"
                minHeight="46px"
              />
            ) : null}

            <HorizontalNavButton
              label={savingPlayLater ? "…" : playLaterActive ? "-" : "+"}
              disabled={savingPlayLater}
              onClick={() => {
                void onTogglePlayLater();
              }}
              onDirection={(button) => onInstallActionDirection(isResourcePoolEntry ? 3 : 2, button)}
              buttonRef={(node) => {
                installActionButtonRefs.current[isResourcePoolEntry ? 3 : 2] = node;
              }}
              flex="0 0 46px"
              width="46px"
              minWidth="46px"
              maxWidth="46px"
              minHeight="46px"
              compact={true}
            />
          </div>
        </div>
      </div>
      </>
    </ModalRoot>
  );
}

function NativeLibraryManageModal(props: {
  group: CatalogGroup;
  cover: CatalogCoverData | null;
  proxyBaseUrl?: string;
  uninstallingKey?: string;
  onUninstall: (item: Partial<CatalogItem> | null | undefined) => Promise<void> | void;
  closeModal?: () => void;
}) {
  const variants = useMemo(
    () => sortCatalogVariants((Array.isArray(props.group?.variants) && props.group.variants.length > 0 ? props.group.variants : [props.group]) as CatalogItem[]),
    [props.group],
  );
  const isMultiDiscBundle = useMemo(() => {
    const discCount = Math.max(0, Number(props.group?.disc_count || 0));
    const relatedGameCount = Array.isArray(props.group?.related_game_ids) ? props.group.related_game_ids.length : 0;
    return discCount > 1 || relatedGameCount > 1;
  }, [props.group]);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const selectedVariant = variants[selectedVariantIndex] || variants[0] || props.group;
  const modalMode: NativeLibraryKind = resolveCatalogLibraryMode(selectedVariant);
  const fallbackCover = useMemo(
    () => buildLibraryPlaceholderCover(selectedVariant, modalMode, "portrait"),
    [modalMode, selectedVariant],
  );
  const coverCandidates = useMemo(() => {
    const candidates = buildPreferredCoverCandidates(selectedVariant, props.cover || null, props.proxyBaseUrl || "");
    candidates.push(fallbackCover);
    return candidates.filter(Boolean);
  }, [fallbackCover, props.cover, props.proxyBaseUrl, selectedVariant]);
  const [coverIndex, setCoverIndex] = useState<number>(0);
  const [loadedCover, setLoadedCover] = useState<string>("");
  const manageActionButtonRefs = useRef<Array<HTMLDivElement | null>>([]);
  const currentCover = coverCandidates[Math.min(coverIndex, Math.max(coverCandidates.length - 1, 0))] || fallbackCover;
  const selectedTitles = useMemo(() => splitCatalogDisplayTitles(selectedVariant), [selectedVariant]);
  const modalPrimaryTitle = String(selectedTitles.titleZh || selectedTitles.titleDisplay || props.group.title || "已安装游戏").trim();
  const modalSecondaryTitle = String(selectedTitles.titleEn || "").trim();
  const platformLabel = getNativeLibraryModeMeta(modalMode).platformLabel;
  const versionMeta = useMemo(() => extractCatalogVariantVersionMeta(selectedVariant), [selectedVariant]);
  const installSizeBytes = Math.max(
    0,
    Number(selectedVariant?.install_size_bytes || selectedVariant?.size_bytes || 0),
  );
  const installSizeText =
    String(selectedVariant?.install_size_text || "").trim() ||
    String(selectedVariant?.size_text || "").trim() ||
    (installSizeBytes > 0 ? formatBytes(installSizeBytes) : "-");
  const playtimeText = formatPlaytimeText(
    Math.max(0, Number(selectedVariant?.playtime_seconds || 0)),
    String(selectedVariant?.playtime_text || "").trim(),
  );
  const lastPlayedText = formatLastPlayedText(Math.max(0, Number(selectedVariant?.playtime_last_played_at || 0)));
  const installPath = String(selectedVariant?.install_path || "").trim();
  const selectedUninstallKey = `${String(selectedVariant?.game_id || "").trim()}::${installPath}`;
  const uninstalling = Boolean(props.uninstallingKey) && props.uninstallingKey === selectedUninstallKey;

  useEffect(() => {
    setCoverIndex(0);
  }, [coverCandidates]);

  useEffect(() => {
    if (currentCover === fallbackCover) {
      setLoadedCover(currentCover);
      return;
    }
    setLoadedCover((prev) => (prev === currentCover ? prev : ""));
  }, [currentCover, fallbackCover]);

  const variantOptions = useMemo(
    () => {
      if (isMultiDiscBundle) return [];
      return variants.map((item, index) => {
        const versionMeta = extractCatalogVariantVersionMeta(item);
        const labelParts = [buildCatalogVariantLabel(item)];
        const versionLabel = versionMeta.raw || versionMeta.badgeText;
        if (versionLabel) labelParts.push(versionLabel);
        return {
          data: index,
          label: labelParts.filter(Boolean).join(" · "),
        };
      });
    },
    [isMultiDiscBundle, variants],
  );

  const onManageActionDirection = useCallback(
    (index: number, button: number) => handleHorizontalGamepadRowNavigation(button, manageActionButtonRefs.current, index),
    [],
  );

  return (
    // @ts-ignore ModalRoot is intentionally loosely typed
    <ModalRoot
      onCancel={() => {
        props.closeModal?.();
      }}
      onEscKeypress={() => {
        props.closeModal?.();
      }}
      bDisableBackgroundDismiss={false}
      bHideCloseIcon={true}
    >
      <>
        <style>{`
          .freedeck-install-action-focusable {
            outline: none !important;
            box-shadow: none !important;
            background-image: none !important;
            filter: none !important;
          }
          .freedeck-install-action-focusable .freedeck-install-action-button-shell {
            width: 100%;
            box-sizing: border-box;
            border: 2px solid transparent;
            border-radius: 0;
            transition: border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease;
          }
          .freedeck-install-action-focusable,
          .freedeck-install-action-focusable *,
          .freedeck-install-action-focusable *::before,
          .freedeck-install-action-focusable *::after {
            outline: none !important;
          }
          .freedeck-install-action-focusable .freedeck-install-action-dialog-button,
          .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus,
          .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus-visible,
          .freedeck-install-action-focusable .freedeck-install-action-dialog-button:focus-within,
          .freedeck-install-action-focusable button,
          .freedeck-install-action-focusable button:focus,
          .freedeck-install-action-focusable button:focus-visible,
          .freedeck-install-action-focusable [role="button"],
          .freedeck-install-action-focusable [role="button"]:focus,
          .freedeck-install-action-focusable [role="button"]:focus-visible {
            outline: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            background-image: none !important;
            filter: none !important;
            transform: none !important;
          }
          .freedeck-install-action-focusable [class*="Focus"],
          .freedeck-install-action-focusable [class*="focus"],
          .freedeck-install-action-focusable [class*="Highlight"],
          .freedeck-install-action-focusable [class*="highlight"] {
            box-shadow: none !important;
            outline: none !important;
            background-image: none !important;
            filter: none !important;
            transform: none !important;
          }
          .freedeck-install-action-focusable:focus,
          .freedeck-install-action-focusable:focus-within {
            outline: none !important;
            box-shadow: none !important;
          }
          .freedeck-install-action-focusable:focus .freedeck-install-action-button-shell,
          .freedeck-install-action-focusable:focus-within .freedeck-install-action-button-shell {
            border-color: rgba(255, 255, 255, 0.92);
            box-shadow: 0 0 0 1px rgba(18, 24, 34, 0.5);
          }
          .freedeck-install-action-focusable .freedeck-install-action-button-shell.is-disabled {
            opacity: 0.82;
          }
          .freedeck-install-action-focusable .freedeck-install-action-dialog-button {
            border-radius: 0 !important;
          }
        `}</style>
        <div
          style={{
            fontSize: "26px",
            lineHeight: 1.15,
            fontWeight: 800,
            color: "#f2f6fb",
            marginBottom: "12px",
            letterSpacing: "0.01em",
          }}
        >
          {modalPrimaryTitle}
        </div>

        {variantOptions.length > 1 ? (
          <DropdownItem
            label="版本"
            rgOptions={variantOptions}
            selectedOption={selectedVariantIndex}
            onChange={(option) => setSelectedVariantIndex(Math.max(0, Number(option?.data || 0)))}
          />
        ) : null}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "156px minmax(0, 1fr)",
            gap: "14px",
            marginTop: variantOptions.length > 1 ? "10px" : "0",
            alignItems: "start",
          }}
        >
          <div
            style={{
              position: "relative",
              width: "156px",
              height: "234px",
              overflow: "hidden",
              borderRadius: "0",
              backgroundColor: "rgba(255,255,255,0.05)",
              backgroundImage: `url("${fallbackCover}")`,
              backgroundPosition: "center",
              backgroundSize: "cover",
              backgroundRepeat: "no-repeat",
              boxShadow: "0 14px 34px rgba(0,0,0,0.34)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <img
              src={currentCover}
              alt={String(modalPrimaryTitle || modalSecondaryTitle || props.group.title || "游戏封面")}
              referrerPolicy="no-referrer"
              decoding="async"
              onLoad={() => setLoadedCover(currentCover)}
              onError={() => {
                setLoadedCover("");
                setCoverIndex((current) => (current >= coverCandidates.length - 1 ? current : current + 1));
              }}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
                opacity: currentCover === fallbackCover || loadedCover === currentCover ? 1 : 0,
                transition: "opacity 160ms ease",
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              minWidth: 0,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
              {modalSecondaryTitle ? (
                <div
                  style={{
                    fontSize: "13px",
                    lineHeight: 1.35,
                    fontWeight: 500,
                    color: "rgba(236,241,246,0.78)",
                    letterSpacing: "0.02em",
                  }}
                >
                  {modalSecondaryTitle}
                </div>
              ) : null}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}>
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    lineHeight: 1.4,
                    color: "rgba(236,241,246,0.92)",
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  {platformLabel}
                </div>
                {versionMeta.shareUser ? (
                  <div
                    style={{
                      padding: "3px 8px",
                      fontSize: "11px",
                      lineHeight: 1.4,
                      color: "rgba(255, 230, 191, 0.96)",
                      background: "rgba(255, 190, 92, 0.12)",
                      border: "1px solid rgba(255, 190, 92, 0.24)",
                    }}
                  >
                    {`分享：${versionMeta.shareUser}`}
                  </div>
                ) : null}
                {versionMeta.badgeText ? (
                  <div
                    style={{
                      padding: "3px 8px",
                      fontSize: "11px",
                      lineHeight: 1.4,
                      color: "rgba(236,241,246,0.92)",
                      background: "rgba(98, 169, 255, 0.14)",
                      border: "1px solid rgba(98, 169, 255, 0.24)",
                    }}
                  >
                    {versionMeta.versionToken ? versionMeta.badgeText : `版本：${versionMeta.badgeText}`}
                  </div>
                ) : null}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "10px",
                padding: "10px 12px",
                background: "rgba(255,255,255,0.045)",
                border: "1px solid rgba(255,255,255,0.07)",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gap: "4px",
                  alignItems: "start",
                  minWidth: 0,
                }}
              >
                <div style={{ fontSize: "11px", lineHeight: 1.5, color: "rgba(236,241,246,0.58)" }}>游玩时长</div>
                <div style={{ fontSize: "13px", lineHeight: 1.45, color: "#eef4fa", fontWeight: 700 }}>{playtimeText}</div>
              </div>

              <div
                style={{
                  display: "grid",
                  gap: "4px",
                  alignItems: "start",
                  minWidth: 0,
                }}
              >
                <div style={{ fontSize: "11px", lineHeight: 1.5, color: "rgba(236,241,246,0.58)" }}>占用空间</div>
                <div style={{ fontSize: "13px", lineHeight: 1.45, color: "#eef4fa", fontWeight: 700 }}>{installSizeText}</div>
              </div>
            </div>

            <div
              style={{
                padding: "8px 10px",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.05)",
                fontSize: "12px",
                lineHeight: 1.5,
                color: "rgba(236,241,246,0.74)",
              }}
            >
              {`最近游玩：${lastPlayedText}`}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "stretch",
                gap: "12px",
                marginTop: "8px",
              }}
            >
              <HorizontalNavButton
                label={uninstalling ? "卸载中..." : "卸载"}
                disabled={!installPath || uninstalling}
                onClick={() => {
                  if (!installPath || uninstalling) return;
                  props.closeModal?.();
                  void props.onUninstall(selectedVariant);
                }}
                onDirection={(button) => onManageActionDirection(0, button)}
                buttonRef={(node) => {
                  manageActionButtonRefs.current[0] = node;
                }}
                flex="1 1 0"
                minHeight="46px"
              />

              <HorizontalNavButton
                label="取消"
                onClick={() => {
                  props.closeModal?.();
                }}
                onDirection={(button) => onManageActionDirection(1, button)}
                buttonRef={(node) => {
                  manageActionButtonRefs.current[1] = node;
                }}
                flex="1 1 0"
                minHeight="46px"
              />
            </div>
          </div>
        </div>
      </>
    </ModalRoot>
  );
}

interface NativeLibraryGridCardProps {
  group: CatalogGroup;
  mode: NativeLibraryKind;
  gridIndex: number;
  priority: boolean;
  installed?: boolean;
  cover: CatalogCoverData | null;
  proxyBaseUrl?: string;
  buttonRef?: ((node: HTMLDivElement | null) => void) | null;
  onNavigate?: ((group: CatalogGroup, button: number) => boolean) | null;
  onButtonDown?: ((group: CatalogGroup, button: number) => boolean) | null;
  onSort?: ((event?: Event | CustomEvent | null) => void) | null;
  onSearch?: (() => void) | null;
  onFilter?: ((event?: Event | CustomEvent | null) => void) | null;
  actionDescriptionMap?: Record<number, unknown> | null;
  onCancel?: (() => void) | null;
  onPreview: (group: CatalogGroup) => void;
  onOpen: (group: CatalogGroup) => void;
}

interface NativeLibraryLoadMoreCardProps {
  loading: boolean;
  buttonRef?: ((node: HTMLDivElement | null) => void) | null;
  actionDescriptionMap?: Record<number, unknown> | null;
  onOpen: () => void;
  onSort?: ((event?: Event | CustomEvent | null) => void) | null;
  onSearch?: (() => void) | null;
  onFilter?: ((event?: Event | CustomEvent | null) => void) | null;
  onButtonDown?: ((button: number) => boolean) | null;
  onDirection?: ((button: number) => boolean) | null;
  onCancel?: (() => void) | null;
}

interface NativeLibraryCollectionCardProps {
  entry: EmulatorCollectionEntry;
  gridIndex: number;
  priority: boolean;
  coverMap: Record<string, CatalogCoverData>;
  proxyBaseUrl?: string;
  buttonRef?: ((node: HTMLDivElement | null) => void) | null;
  onNavigate?: ((mode: EmulatorLibraryKind, button: number) => boolean) | null;
  onButtonDown?: ((mode: EmulatorLibraryKind, button: number) => boolean) | null;
  onSearch?: (() => void) | null;
  onPreview?: ((entry: EmulatorCollectionEntry) => void) | null;
  onCancel?: (() => void) | null;
  onOpen: (entry: EmulatorCollectionEntry) => void;
}

const NativeLibraryGridCard = memo(function NativeLibraryGridCard(props: NativeLibraryGridCardProps) {
  const cardRootRef = useRef<HTMLDivElement | null>(null);
  const sizeLabel = useMemo(() => {
    const normalizeSizeText = (value: string | undefined | null): string => {
      const normalized = String(value || "").trim();
      if (!normalized) return "";
      if (["未知", "文件夹", "FOLDER", "-", "--"].includes(normalized)) return "";
      return normalized;
    };

    const downloadSizeText = normalizeSizeText(props.group.size_text);
    if (downloadSizeText) return downloadSizeText;

    const downloadSizeBytes = Number(props.group.size_bytes || 0);
    if (Number.isFinite(downloadSizeBytes) && downloadSizeBytes > 0) {
      return formatBytes(downloadSizeBytes);
    }

    if (props.mode === "library") {
      const installSizeText = normalizeSizeText(props.group.install_size_text);
      if (installSizeText) return installSizeText;

      const installSizeBytes = Number(props.group.install_size_bytes || 0);
      if (Number.isFinite(installSizeBytes) && installSizeBytes > 0) {
        return formatBytes(installSizeBytes);
      }
    }

    return "未知";
  }, [props.group.install_size_bytes, props.group.install_size_text, props.group.size_bytes, props.group.size_text, props.mode]);
  const fallbackCover = useMemo(
    () => buildLibraryPlaceholderCover(props.group, props.mode, "portrait"),
    [props.group, props.mode],
  );
  const displayTitles = useMemo(() => splitCatalogDisplayTitles(props.group), [props.group]);
  const primaryTitle = useMemo(
    () => String(displayTitles.titleZh || displayTitles.titleDisplay || props.group.title || "").trim(),
    [displayTitles.titleDisplay, displayTitles.titleZh, props.group.title],
  );
  const secondaryTitle = useMemo(() => {
    const fallback = String(displayTitles.titleDisplay || props.group.title || "").trim();
    const next = String(displayTitles.titleEn || "").trim();
    if (next && next !== primaryTitle) return next;
    if (!displayTitles.titleZh && fallback && fallback !== primaryTitle) return fallback;
    return next || fallback;
  }, [displayTitles.titleDisplay, displayTitles.titleEn, displayTitles.titleZh, primaryTitle, props.group.title]);
  const [sideInfoDirection, setSideInfoDirection] = useState<"right" | "left">("right");
  const coverCandidates = useMemo(() => {
    const candidates = buildPreferredCoverCandidates(props.group, props.cover, props.proxyBaseUrl || "");
    candidates.push(fallbackCover);
    return candidates.filter(Boolean);
  }, [fallbackCover, props.cover, props.group, props.proxyBaseUrl]);
  const previewCover = useMemo(
    () => buildReliableCatalogPreviewCover(props.group, props.cover, fallbackCover, props.proxyBaseUrl || ""),
    [fallbackCover, props.cover, props.group, props.proxyBaseUrl],
  );
  const [coverIndex, setCoverIndex] = useState<number>(0);

  useEffect(() => {
    setCoverIndex(0);
  }, [coverCandidates]);

  const src =
    coverCandidates[Math.min(coverIndex, Math.max(coverCandidates.length - 1, 0))] ||
    fallbackCover;
  const useContainedCover = useMemo(
    () => props.mode === "psp" || shouldContainCatalogCover(src, props.group, props.cover),
    [props.cover, props.group, props.mode, src],
  );
  const [loadedSrc, setLoadedSrc] = useState<string>(src === fallbackCover ? src : "");

  useEffect(() => {
    if (src === fallbackCover) {
      setLoadedSrc(src);
      return;
    }
    setLoadedSrc((current) => (current === src ? current : ""));
  }, [fallbackCover, src]);

  useEffect(() => {
    maybeReportLibraryCoverDebug("card_seed", props.group, coverCandidates, src, coverIndex, {
      proxy_base_url: String(props.proxyBaseUrl || "").trim(),
      fallback_cover: fallbackCover,
      preview_cover: previewCover,
    });
  }, [coverCandidates, coverIndex, fallbackCover, previewCover, props.group, props.proxyBaseUrl, src]);

  const imageVisible = src === fallbackCover || loadedSrc === src || (Boolean(previewCover) && previewCover !== fallbackCover);
  const coverWrapBackgroundImage = useMemo(() => {
    const candidate = String((useContainedCover ? (previewCover || src) : "") || "").trim();
    if (!candidate || candidate === fallbackCover) {
      return `url("${fallbackCover}")`;
    }
    return `linear-gradient(180deg, rgba(4, 8, 14, 0.28), rgba(4, 8, 14, 0.42)), url("${candidate}"), url("${fallbackCover}")`;
  }, [fallbackCover, previewCover, src, useContainedCover]);
  const coverBackdropUrl = useMemo(() => {
    const candidate = String(previewCover || src || fallbackCover || "").trim();
    if (!candidate) return "none";
    return `linear-gradient(180deg, rgba(5, 9, 15, 0.16), rgba(5, 9, 15, 0.72)), url(${JSON.stringify(candidate)})`;
  }, [fallbackCover, previewCover, src]);
  const updateSideInfoDirection = useCallback(() => {
    const isLastInRow = props.gridIndex % LIBRARY_GRID_COLUMNS === LIBRARY_GRID_COLUMNS - 1;
    setSideInfoDirection(isLastInRow ? "left" : "right");
  }, [props.gridIndex]);

  return (
    <div
      ref={cardRootRef}
      className="freedeck-library-grid-card"
      onFocusCapture={() => {
        updateSideInfoDirection();
        props.onPreview(props.group);
      }}
      onMouseEnter={() => {
        updateSideInfoDirection();
        props.onPreview(props.group);
      }}
      style={{ position: "relative" }}
    >
      <Focusable
        ref={props.buttonRef || undefined}
        className="freedeck-library-grid-card-button"
        focusClassName={getNativeLibraryFocusClassName() || undefined}
        focusWithinClassName={getNativeLibraryFocusClassName() || undefined}
        actionDescriptionMap={props.actionDescriptionMap || undefined}
        onClick={() => props.onOpen(props.group)}
        onOKButton={() => props.onOpen(props.group)}
        onOKActionDescription="选择"
        onCancelButton={() => props.onCancel?.()}
        onCancel={() => props.onCancel?.()}
        onCancelActionDescription="返回"
        onSecondaryButton={(event) => props.onSort?.(event)}
        onSecondaryActionDescription="排序"
        onOptionsButton={() => props.onSearch?.()}
        onOptionsActionDescription="搜索"
        onMenuButton={(event) => props.onFilter?.(event)}
        onMenuActionDescription="筛选类型"
        onGamepadDirection={(event) => {
          const handled = props.onNavigate?.(props.group, Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        onButtonDown={(event) => {
          const handled = props.onButtonDown?.(props.group, Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        style={{
          width: "100%",
          height: "200px",
          minHeight: "200px",
          maxHeight: "200px",
          padding: "0",
          overflow: "visible",
          borderRadius: "0",
          border: "none",
          background: "transparent",
          boxShadow: "none",
          display: "block",
          cursor: "pointer",
          textAlign: "left",
          transition: "background 210ms ease",
        }}
      >
        <div className="freedeck-library-grid-card-frame">
          <div className="freedeck-library-grid-card-backdrop" style={{ backgroundImage: coverBackdropUrl }} />
          {props.installed ? (
            <div className="freedeck-library-grid-card-installed-badge" aria-label="已安装" title="已安装">
              <span className="freedeck-library-grid-card-installed-badge-check" aria-hidden="true">
                ✓
              </span>
            </div>
          ) : null}
          <div
            className={`freedeck-library-grid-card-cover-wrap${imageVisible ? " is-loaded" : ""}`}
            style={{
              backgroundImage: coverWrapBackgroundImage,
            }}
          >
            <img
              className="freedeck-library-grid-card-cover"
              src={src}
              alt={props.group.title}
              loading={props.priority ? "eager" : "lazy"}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedSrc(src)}
              onError={() => {
                setLoadedSrc("");
                maybeReportLibraryCoverDebug("card_error", props.group, coverCandidates, src, coverIndex, {
                  proxy_base_url: String(props.proxyBaseUrl || "").trim(),
                  fallback_cover: fallbackCover,
                  preview_cover: previewCover,
                });
                setCoverIndex((current) => {
                  if (current >= coverCandidates.length - 1) return current;
                  return current + 1;
                });
              }}
              style={{
                opacity: imageVisible ? 1 : 0,
                transform: "scale(1)",
                transition: "opacity 140ms ease",
                willChange: "opacity",
                objectFit: useContainedCover ? "contain" : "cover",
                objectPosition: "center center",
                imageRendering: "auto",
                filter: useContainedCover ? "contrast(1.03) saturate(1.04)" : "none",
                background: useContainedCover ? "rgba(0,0,0,0.18)" : "transparent",
              }}
            />
          </div>
          <div
            className={`freedeck-library-grid-card-sideinfo${sideInfoDirection === "left" ? " is-sideinfo-left" : ""}`}
          >
            <div className="freedeck-library-grid-card-sideinfo-line freedeck-library-grid-card-sideinfo-line-primary">
              {primaryTitle || "-"}
            </div>
            <div className="freedeck-library-grid-card-sideinfo-line freedeck-library-grid-card-sideinfo-line-secondary">
              {secondaryTitle || "-"}
            </div>
            <div className="freedeck-library-grid-card-sideinfo-line freedeck-library-grid-card-sideinfo-line-meta">
              {`存储空间 ${sizeLabel}`}
            </div>
          </div>
        </div>
      </Focusable>
    </div>
  );
});

const NativeLibraryLoadMoreCard = memo(function NativeLibraryLoadMoreCard(props: NativeLibraryLoadMoreCardProps) {
  return (
    <div
      className="freedeck-library-grid-card freedeck-library-load-more-card"
      style={{ position: "relative" }}
    >
      <Focusable
        ref={props.buttonRef || undefined}
        className="freedeck-library-grid-card-button"
        focusClassName={getNativeLibraryFocusClassName() || undefined}
        focusWithinClassName={getNativeLibraryFocusClassName() || undefined}
        actionDescriptionMap={props.actionDescriptionMap || undefined}
        onClick={props.onOpen}
        onOKButton={props.onOpen}
        onOKActionDescription="加载更多"
        onCancelButton={() => props.onCancel?.()}
        onCancel={() => props.onCancel?.()}
        onCancelActionDescription="返回"
        onSecondaryButton={(event) => props.onSort?.(event)}
        onSecondaryActionDescription="排序"
        onOptionsButton={() => props.onSearch?.()}
        onOptionsActionDescription="搜索"
        onMenuButton={(event) => props.onFilter?.(event)}
        onMenuActionDescription="筛选类型"
        onGamepadDirection={(event) => {
          const handled = props.onDirection?.(Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        onButtonDown={(event) => {
          const handled = props.onButtonDown?.(Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        style={{
          width: "100%",
          height: "200px",
          minHeight: "200px",
          maxHeight: "200px",
          padding: "0",
          overflow: "visible",
          borderRadius: "0",
          background: "transparent",
          display: "block",
          pointerEvents: props.loading ? "none" : "auto",
          opacity: props.loading ? 0.92 : 1,
        }}
      >
        <div className="freedeck-library-grid-card-frame freedeck-library-load-more-card-frame">
          <div className="freedeck-library-load-more-card-inner">
            <div className="freedeck-library-load-more-card-title">{props.loading ? "加载中..." : "加载更多"}</div>
            <div className="freedeck-library-load-more-card-subtitle">继续获取更多资源</div>
          </div>
        </div>
      </Focusable>
    </div>
  );
});

/**
 * 设置页面 - 模拟器列表卡片组件
 */
interface EmulatorSquareCardProps {
  emulator: EmulatorManagerData;
  status: SwitchEmulatorStatusData & { loaded: boolean };
  downloading: boolean;
  uninstalling: boolean;
  cover?: CatalogCoverData | null;
  onDownload: () => void;
  onUninstall: () => void;
  onConfigure: () => void;
  proxyBaseUrl?: string;
  cardRef?: (node: HTMLDivElement | null) => void;
  primaryActionRef?: (node: HTMLDivElement | null) => void;
  secondaryActionRef?: (node: HTMLDivElement | null) => void;
  onNavigateCard?: (button: number) => boolean;
  onNavigateAction?: (actionIndex: number, button: number) => boolean;
}

function buildEmulatorManagerCatalogPseudoItem(emulator: EmulatorManagerData): Partial<CatalogItem> {
  const platform = String(emulator.platform || "").trim().toLowerCase();
  const displayName = String(emulator.displayName || "").trim();
  const emulatorName = String(emulator.emulatorName || emulator.displayName || "").trim();
  return {
    game_id: String(emulator.packageGameId || "").trim(),
    title: emulatorName || displayName,
    title_zh: displayName,
    title_en: emulatorName || displayName,
    platform,
    category_parent: platform,
    categories: `emulator/${platform}`,
  };
}

function buildEmulatorManagerCoverCandidates(
  emulator: EmulatorManagerData,
  cover: CatalogCoverData | null | undefined,
  fallbackArtwork: string,
  hardwareArtwork: string,
  placeholderCover: string,
  proxyBaseUrl = "",
): string[] {
  const pseudoItem = buildEmulatorManagerCatalogPseudoItem(emulator);
  const candidates: string[] = [];
  const push = (value: string | undefined | null) => {
    const next = String(value || "").trim();
    if (!next || candidates.includes(next)) return;
    candidates.push(next);
  };

  push(String(cover?.cover_url || "").trim());
  push(String(cover?.square_cover_url || "").trim());
  for (const candidate of collectCatalogCoverCandidates(pseudoItem, cover, proxyBaseUrl)) {
    push(candidate);
  }
  push(fallbackArtwork);
  push(hardwareArtwork);
  push(placeholderCover);

  return candidates;
}

function buildEmulatorManagerBackdropImage(coverImage: string): string {
  const resolved = String(coverImage || "").trim();
  if (!resolved) return "none";
  return `linear-gradient(180deg, rgba(5, 9, 14, 0.18), rgba(5, 9, 14, 0.72)), url(${JSON.stringify(resolved)})`;
}

const EmulatorSquareCard = memo(function EmulatorSquareCard(props: EmulatorSquareCardProps) {
  const cardFocusRef = useRef<HTMLDivElement | null>(null);
  const primaryActionHostRef = useRef<HTMLDivElement | null>(null);
  const secondaryActionHostRef = useRef<HTMLDivElement | null>(null);
  const isInstalled = props.status.loaded && props.status.installed;
  const isDownloading = props.downloading;
  const isUninstalling = props.uninstalling;
  const isBusy = isDownloading || isUninstalling;
  const emulatorMode = useMemo(
    () => resolveEmulatorLibraryKind(props.emulator.platform),
    [props.emulator.platform],
  );
  const pseudoItem = useMemo(
    () => buildEmulatorManagerCatalogPseudoItem(props.emulator),
    [props.emulator],
  );
  const backgroundArtwork = useMemo(
    () => buildEmulatorManagerArtworkUrl(props.emulator.backgroundAsset, props.proxyBaseUrl || ""),
    [props.emulator.backgroundAsset, props.proxyBaseUrl],
  );
  const placeholderCover = useMemo(
    () => buildLibraryPlaceholderCover(pseudoItem, "library"),
    [pseudoItem],
  );
  const hardwareArtwork = useMemo(
    () => (emulatorMode ? buildCollectionPlatformBadge(emulatorMode, props.proxyBaseUrl || "") : ""),
    [emulatorMode, props.proxyBaseUrl],
  );
  const coverCandidates = useMemo(
    () => buildEmulatorManagerCoverCandidates(
      props.emulator,
      props.cover || null,
      backgroundArtwork,
      hardwareArtwork,
      placeholderCover,
      props.proxyBaseUrl || "",
    ),
    [backgroundArtwork, hardwareArtwork, placeholderCover, props.cover, props.emulator, props.proxyBaseUrl],
  );
  const [coverIndex, setCoverIndex] = useState<number>(0);
  useEffect(() => {
    setCoverIndex(0);
  }, [coverCandidates]);
  const coverImage = useMemo(
    () => coverCandidates[Math.min(coverIndex, Math.max(coverCandidates.length - 1, 0))] || "",
    [coverCandidates, coverIndex],
  );
  const backdropImage = useMemo(
    () => buildEmulatorManagerBackdropImage(coverImage),
    [coverImage],
  );
  const statusLabel = !props.status.loaded ? "检测中" : isInstalled ? "已安装" : "未安装";
  const posterImage = coverImage || backgroundArtwork || hardwareArtwork || placeholderCover;

  const actionLabel = isUninstalling ? "卸载中..." : isDownloading ? "创建中..." : isInstalled ? "卸载" : "下载";
  const focusPrimaryAction = useCallback(() => {
    const candidates = [primaryActionHostRef.current, secondaryActionHostRef.current].filter(Boolean) as HTMLDivElement[];
    const preferred =
      candidates.find((node) => {
        const button = node.querySelector("button") as HTMLButtonElement | null;
        return button ? !button.disabled : true;
      }) ||
      primaryActionHostRef.current ||
      secondaryActionHostRef.current ||
      cardFocusRef.current;
    focusNavigableElement(preferred);
  }, []);
  const focusCard = useCallback(() => {
    focusNavigableElement(cardFocusRef.current);
  }, []);

  return (
    <div className="freedeck-settings-emulator-card">
      <Focusable
        ref={(node) => {
          cardFocusRef.current = node;
          props.cardRef?.(node);
        }}
        className="freedeck-settings-emulator-card-focusable"
        focusClassName={getNativeLibraryFocusClassName() || undefined}
        focusWithinClassName={getNativeLibraryFocusClassName() || undefined}
        onOKButton={focusPrimaryAction}
        onOKActionDescription="进入操作"
        onGamepadDirection={(event) => {
          const handled = props.onNavigateCard?.(Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        style={{
          width: "100%",
          height: "100%",
          minHeight: "0",
          padding: "0",
          overflow: "visible",
          borderRadius: "0",
          border: "none",
          background: "transparent",
          boxShadow: "none",
          display: "block",
          cursor: "pointer",
        }}
      >
        <div
          className="freedeck-settings-emulator-card-surface"
          style={{ backgroundColor: "transparent" }}
        >
          <div
            className="freedeck-settings-emulator-card-backdrop"
            style={{
              backgroundImage: backdropImage,
              backgroundSize: "cover",
              backgroundPosition: "center center",
              opacity: posterImage ? 0.48 : 0,
            }}
          />
          <div className="freedeck-settings-emulator-card-scrim" />
          <div className="freedeck-settings-emulator-card-body">
            <div className="freedeck-settings-emulator-art-wrap">
              <div className="freedeck-settings-emulator-cover">
                {posterImage ? (
                  <img
                    className="freedeck-settings-emulator-cover-image"
                    src={posterImage}
                    alt={props.emulator.displayName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      setCoverIndex((current) => (current >= coverCandidates.length - 1 ? current : current + 1));
                    }}
                  />
                ) : (
                  <img
                    className="freedeck-settings-emulator-art-image"
                    src={hardwareArtwork || backgroundArtwork}
                    alt={props.emulator.displayName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            </div>
            <div className="freedeck-settings-emulator-meta">
              <div className="freedeck-settings-emulator-card-badges">
                <div
                  className={`freedeck-settings-emulator-status${isInstalled ? " is-installed" : !props.status.loaded ? " is-pending" : ""}${isBusy ? " is-busy" : ""}`}
                >
                  {statusLabel}
                </div>
                <div className="freedeck-settings-emulator-platform">{String(props.emulator.platform || "").trim().toUpperCase()}</div>
              </div>
              <div className="freedeck-settings-emulator-title" title={props.emulator.displayName}>
                {props.emulator.displayName}
              </div>
              <div className="freedeck-settings-emulator-brand" title={props.emulator.emulatorName}>
                {props.emulator.emulatorName}
              </div>
              <div className="freedeck-settings-emulator-description">
                {isInstalled ? "已接入 Freedeck，可直接配置或卸载。" : "未安装，可直接创建下载任务。"}
              </div>
            </div>
            <div className="freedeck-settings-emulator-actions">
              <div
                ref={(node) => {
                  primaryActionHostRef.current = node;
                  props.primaryActionRef?.(node);
                }}
              >
                <DialogButton
                  disabled={!props.status.loaded || isBusy}
                  onClick={() => {
                    if (!props.status.loaded || isBusy) return;
                    if (isInstalled) {
                      props.onUninstall();
                    } else {
                      props.onDownload();
                    }
                  }}
                  onOKButton={() => {
                    if (!props.status.loaded || isBusy) return;
                    if (isInstalled) {
                      props.onUninstall();
                    } else {
                      props.onDownload();
                    }
                  }}
                  {...({
                    onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                      const handled = props.onNavigateAction?.(0, Number(event?.detail?.button || 0));
                      if (!handled) return;
                      event?.preventDefault?.();
                      event?.stopPropagation?.();
                    },
                    onCancelButton: () => {
                      focusCard();
                    },
                  } as Record<string, unknown>)}
                  style={{ width: "100%", minWidth: "0", minHeight: "34px" }}
                >
                  {actionLabel}
                </DialogButton>
              </div>
              <div
                ref={(node) => {
                  secondaryActionHostRef.current = node;
                  props.secondaryActionRef?.(node);
                }}
              >
                <DialogButton
                  disabled={isBusy}
                  onClick={() => {
                    if (isBusy) return;
                    props.onConfigure();
                  }}
                  onOKButton={() => {
                    if (isBusy) return;
                    props.onConfigure();
                  }}
                  {...({
                    onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                      const handled = props.onNavigateAction?.(1, Number(event?.detail?.button || 0));
                      if (!handled) return;
                      event?.preventDefault?.();
                      event?.stopPropagation?.();
                    },
                    onCancelButton: () => {
                      focusCard();
                    },
                  } as Record<string, unknown>)}
                  style={{ width: "100%", minWidth: "0", minHeight: "34px" }}
                >
                  配置
                </DialogButton>
              </div>
            </div>
          </div>
        </div>
      </Focusable>
    </div>
  );
});

const NativeLibraryCollectionCard = memo(function NativeLibraryCollectionCard(props: NativeLibraryCollectionCardProps) {
  const platformBadge = useMemo(
    () => buildCollectionPlatformBadge(props.entry.mode, props.proxyBaseUrl || ""),
    [props.entry.mode, props.proxyBaseUrl],
  );
  const surfacePalette = useMemo(
    () => COLLECTION_CARD_SURFACE_PALETTES[props.entry.mode] || DEFAULT_COLLECTION_CARD_SURFACE_PALETTE,
    [props.entry.mode],
  );
  const sampleTiles = useMemo(() => {
    const source = props.entry.samples.slice(0, COLLECTION_OVERVIEW_REQUEST_PAGE_SIZE);
    if (!source.length) return [];
    return source.map((sample, index) => {
      const resolvedCover = props.coverMap[catalogCoverCacheKey(sample)] || null;
      const fallback = buildLibraryPlaceholderCover(sample, props.entry.mode, "portrait");
      const url = buildReliableCatalogPreviewCover(sample, resolvedCover, fallback, props.proxyBaseUrl || "") || fallback;
      return {
        key: `${props.entry.mode}:${sample.group_key}:${index}`,
        url,
        opacity: Math.max(0.48, 0.94 - index * 0.04),
      };
    });
  }, [props.coverMap, props.entry.mode, props.entry.samples, props.proxyBaseUrl]);
  const statusText = useMemo(() => {
    if (props.entry.loadError) return "读取失败";
    if (props.entry.loading) return "目录准备中";
    if (props.entry.total > 0) return `${props.entry.total} 款`;
    return "空目录";
  }, [props.entry.loadError, props.entry.loading, props.entry.total]);

  const handlePreview = useCallback(() => {
    props.onPreview?.(props.entry);
  }, [props]);

  return (
    <div
      className="freedeck-library-collection-card"
      style={{ position: "relative" }}
      onFocusCapture={handlePreview}
      onMouseEnter={handlePreview}
    >
      <Focusable
        ref={props.buttonRef || undefined}
        className="freedeck-library-collection-card-button"
        focusClassName={getNativeLibraryFocusClassName() || undefined}
        focusWithinClassName={getNativeLibraryFocusClassName() || undefined}
        onClick={() => props.onOpen(props.entry)}
        onOKButton={() => props.onOpen(props.entry)}
        onOKActionDescription="进入列表"
        onCancelButton={() => props.onCancel?.()}
        onCancel={() => props.onCancel?.()}
        onCancelActionDescription="返回"
        onOptionsButton={() => props.onSearch?.()}
        onOptionsActionDescription="搜索"
        onGamepadDirection={(event) => {
          const handled = props.onNavigate?.(props.entry.mode, Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        onButtonDown={(event) => {
          const handled = props.onButtonDown?.(props.entry.mode, Number(event?.detail?.button || 0));
          if (!handled) return;
          event?.preventDefault?.();
          event?.stopPropagation?.();
        }}
        style={{
          width: "100%",
          height: "184px",
          minHeight: "184px",
          maxHeight: "184px",
          padding: "0",
          overflow: "visible",
          borderRadius: "0",
          border: "none",
          background: "transparent",
          boxShadow: "none",
          display: "block",
          cursor: "pointer",
        }}
      >
        <div className="freedeck-library-collection-card-frame">
          <div className="freedeck-library-collection-card-backdrop" />
          <div
            className="freedeck-library-collection-card-surface"
            style={{
              background: `linear-gradient(to top, ${surfacePalette.bottom} 0%, ${surfacePalette.mid} 52%, ${surfacePalette.top} 100%)`,
            }}
          >
            <div className="freedeck-library-collection-card-mosaic" aria-hidden="true">
              {sampleTiles.length > 0
                ? sampleTiles.map((tile) => (
                    <div
                      key={tile.key}
                      className="freedeck-library-collection-card-mosaic-tile"
                      style={{ opacity: tile.opacity }}
                    >
                      <img
                        className="freedeck-library-collection-card-mosaic-image"
                        src={tile.url}
                        alt=""
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  ))
                : Array.from({ length: COLLECTION_OVERVIEW_REQUEST_PAGE_SIZE }, (_, index) => (
                    <div
                      key={`${props.entry.mode}:placeholder:${index}`}
                      className="freedeck-library-collection-card-mosaic-tile is-static"
                      style={{ opacity: Math.max(0.42, 0.9 - index * 0.04) }}
                    />
                  ))}
            </div>
            <div className="freedeck-library-collection-card-scrim" />
            <div
              className={`freedeck-library-collection-card-platform-badge${props.entry.mode === "fc" ? " is-fc-badge" : ""}`}
              aria-hidden="true"
            >
              <img
                className={`freedeck-library-collection-card-platform-image${props.entry.mode === "fc" ? " is-fc-platform-image" : ""}`}
                src={platformBadge}
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="freedeck-library-collection-card-content">
              <div className="freedeck-library-collection-card-title">{props.entry.title}</div>
              <div className="freedeck-library-collection-card-count">{statusText}</div>
            </div>
          </div>
        </div>
      </Focusable>
    </div>
  );
});

function NativeLibraryPage(props: { initialMode?: NativeLibraryKind; initialQuery?: string; routeMode: LibraryRouteMode; routeRequestKey: string }) {
  const [mode, setMode] = useState<NativeLibraryKind>(props.initialMode ?? "library");
  const [sortMode, setSortMode] = useState<LibrarySortMode>(props.routeMode === "search" ? "relevance" : "default");
  const [activeQuery, setActiveQuery] = useState<string>(props.initialQuery ?? "");
  const [panelState, setPanelState] = useState<PanelState>(EMPTY_STATE);
  const [rawItems, setRawItems] = useState<CatalogGroup[]>([]);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>("");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("");
  const [filteredVisibleCount, setFilteredVisibleCount] = useState<number>(NATIVE_LIBRARY_PAGE_SIZE);
  const [reloadNonce] = useState<number>(0);
  const [switchStatus, setSwitchStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps1Status, setPs1Status] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps2Status, setPs2Status] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps3Status, setPs3Status] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [pspStatus, setPspStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [fcStatus, setFcStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [mdStatus, setMdStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [gbaStatus, setGbaStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [threedsStatus, setThreedsStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ndsStatus, setNdsStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [collectionEntries, setCollectionEntries] = useState<EmulatorCollectionEntry[]>([]);
  const [loadingCollections, setLoadingCollections] = useState<boolean>(false);
  const [collectionsErrorMessage, setCollectionsErrorMessage] = useState<string>("");
  const [selectedCollectionMode, setSelectedCollectionMode] = useState<EmulatorLibraryKind | "">("");
  const initialPersistentEmulatorCoverCache = useMemo(() => loadPersistentEmulatorLibraryCoverCache(), []);
  const [coverMap, setCoverMap] = useState<Record<string, CatalogCoverData>>(initialPersistentEmulatorCoverCache.coverMap);
  const [libraryApiBaseUrl, setLibraryApiBaseUrl] = useState<string>("");
  const [uninstallingInstalledLibraryKey, setUninstallingInstalledLibraryKey] = useState<string>("");
  const coverMapRef = useRef<Record<string, CatalogCoverData>>(initialPersistentEmulatorCoverCache.coverMap);
  const rawItemsRef = useRef<CatalogGroup[]>([]);
  const pendingCoverMapPatchRef = useRef<Record<string, CatalogCoverData>>({});
  const coverFlushTimerRef = useRef<number | null>(null);
  const emulatorCoverCachePersistTimerRef = useRef<number | null>(null);
  const coverPendingRef = useRef<Record<string, boolean>>({});
  const coverFailureUntilRef = useRef<Record<string, number>>({});
  const coverQueueRef = useRef<Array<CatalogGroup | CatalogItem>>([]);
  const coverQueuedRef = useRef<Record<string, boolean>>({});
  const coverActiveCountRef = useRef<number>(0);
  const prefetchedPageRef = useRef<{
    signature: string;
    page: number;
    total: number;
    incoming: CatalogGroup[];
    stale?: boolean;
    refreshing?: boolean;
  } | null>(null);
  const prefetchingPageRef = useRef<number>(0);
  const cardButtonRefs = useRef<Record<string, HTMLElement | null>>({});
  const collectionButtonRefs = useRef<Record<string, HTMLElement | null>>({});
  const loadMoreButtonRef = useRef<HTMLDivElement | null>(null);
  const libraryContainerRef = useRef<HTMLDivElement | null>(null);
  const resourcePoolNeedsRefreshRef = useRef<boolean>(true);
  const pendingModeGridFocusRef = useRef<NativeLibraryKind | null>(null);
  const pendingModeTabFocusRef = useRef<NativeLibraryKind | null>(null);
  const pendingSearchFocusRestoreRef = useRef<boolean>(false);
  const lastSearchRouteRequestRef = useRef<string>("");
  const pendingInitialGridFocusRef = useRef<boolean>(true);
  const pendingLoadMoreFocusIndexRef = useRef<number>(-1);
  const persistentEmulatorCoverKeysRef = useRef<Record<string, boolean>>(
    initialPersistentEmulatorCoverCache.keys.reduce<Record<string, boolean>>((accumulator, key) => {
      const normalizedKey = String(key || "").trim();
      if (normalizedKey) accumulator[normalizedKey] = true;
      return accumulator;
    }, {}),
  );
  const filterAutofillRef = useRef<boolean>(false);
  const resourcePoolAutoRefreshTimerRef = useRef<number | null>(null);
  const resourcePoolAutoRefreshAttemptRef = useRef<number>(0);
  const catalogRequestSignatureRef = useRef<string>("");
  const modeRef = useRef<NativeLibraryKind>(mode);
  const deferredRawItems = useDeferredValue(rawItems);
  const deferredActiveCategoryFilter = useDeferredValue(activeCategoryFilter);

  useEffect(() => {
    coverMapRef.current = coverMap;
  }, [coverMap]);

  const flushPersistentEmulatorCoverCache = useCallback(() => {
    if (emulatorCoverCachePersistTimerRef.current !== null) {
      window.clearTimeout(emulatorCoverCachePersistTimerRef.current);
      emulatorCoverCachePersistTimerRef.current = null;
    }
    persistEmulatorLibraryCoverCache(coverMapRef.current, persistentEmulatorCoverKeysRef.current);
  }, []);

  useEffect(() => {
    if (emulatorCoverCachePersistTimerRef.current !== null) {
      window.clearTimeout(emulatorCoverCachePersistTimerRef.current);
    }
    emulatorCoverCachePersistTimerRef.current = window.setTimeout(() => {
      flushPersistentEmulatorCoverCache();
    }, 180);
    return () => {
      if (emulatorCoverCachePersistTimerRef.current !== null) {
        window.clearTimeout(emulatorCoverCachePersistTimerRef.current);
        emulatorCoverCachePersistTimerRef.current = null;
      }
    };
  }, [coverMap, flushPersistentEmulatorCoverCache]);

  useEffect(() => {
    rawItemsRef.current = rawItems;
  }, [rawItems]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const flushPendingCoverMapPatch = useCallback(() => {
    if (coverFlushTimerRef.current !== null) {
      window.clearTimeout(coverFlushTimerRef.current);
      coverFlushTimerRef.current = null;
    }
    const patch = pendingCoverMapPatchRef.current;
    const keys = Object.keys(patch);
    if (keys.length <= 0) return;
    pendingCoverMapPatchRef.current = {};
    setCoverMap((prev) => {
      const next = { ...prev };
      keys.forEach((key) => {
        const value = patch[key];
        if (!value) return;
        next[key] = value;
      });
      return next;
    });
  }, []);

  const scheduleCoverMapPatch = useCallback((cacheKey: string, data: CatalogCoverData) => {
    if (!cacheKey) return;
    pendingCoverMapPatchRef.current[cacheKey] = data;
    if (coverFlushTimerRef.current !== null) return;
    coverFlushTimerRef.current = window.setTimeout(() => {
      flushPendingCoverMapPatch();
    }, CATALOG_COVER_STATE_FLUSH_DELAY_MS);
  }, [flushPendingCoverMapPatch]);

  useEffect(() => () => {
    flushPendingCoverMapPatch();
  }, [flushPendingCoverMapPatch]);

  useEffect(() => () => {
    flushPersistentEmulatorCoverCache();
  }, [flushPersistentEmulatorCoverCache]);

  const visibleLibraryTabs = useMemo(() => getVisibleLibraryTabModes(mode), [mode]);
  const activeVisibleTab = mode;
  const pageSize = NATIVE_LIBRARY_PAGE_SIZE;
  const catalogRequestSignature = `${mode}::${sortMode}::${activeQuery}::${pageSize}`;
  useEffect(() => {
    catalogRequestSignatureRef.current = catalogRequestSignature;
  }, [catalogRequestSignature]);
  const collectionsSearchActive = mode === "collections" && Boolean(String(activeQuery || "").trim());
  const collectionsOverviewActive = mode === "collections" && !collectionsSearchActive;
  const isPlayLaterMode = mode === "later";
  const isInstalledLibraryMode = mode === "installed";
  const emulatorCatalogCallables = useMemo(
    () =>
      ({
        switch: listTianyiSwitchCatalog,
        ps1: listTianyiPs1Catalog,
        ps2: listTianyiPs2Catalog,
        psp: listTianyiPspCatalog,
        "3ds": listTianyi3dsCatalog,
        gba: listTianyiGbaCatalog,
        md: listTianyiMdCatalog,
        nds: listTianyiNdsCatalog,
        ps3: listTianyiPs3Catalog,
        fc: listTianyiFcCatalog,
        arcade: listTianyiArcadeCatalog,
      }) as Record<EmulatorLibraryKind, typeof listTianyiSwitchCatalog>,
    [],
  );

  const loadPanelState = useCallback(async () => {
    try {
      const result = await getTianyiPanelState({ poll_mode: "idle", visible: true, has_focus: true });
      if (result.status === "success" && result.data) {
        setPanelState({
          ...EMPTY_STATE,
          ...result.data,
          settings: { ...EMPTY_SETTINGS, ...(result.data.settings || {}) },
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      Router.CloseSideMenus?.();
    } catch {
      // ignore
    }
    void loadPanelState();
  }, [loadPanelState]);

  useEffect(() => {
    let cancelled = false;

    const adoptBaseUrl = (rawUrl: string) => {
      const candidate = String(rawUrl || "").trim();
      if (!candidate) return;
      try {
        const parsed = new URL(candidate);
        if (!cancelled) {
          setLibraryApiBaseUrl(parsed.origin.replace(/\/+$/, ""));
        }
      } catch {
        // ignore
      }
    };

    adoptBaseUrl(panelState.library_url || "");
    if (String(panelState.library_url || "").trim()) {
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      try {
        const result = await getTianyiLibraryUrl();
        if (result.status !== "success") return;
        adoptBaseUrl(String(result.url || result.data?.url || ""));
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [panelState.library_url]);

  const loadSwitchStatus = useCallback(async () => {
    try {
      const result = await getSwitchEmulatorStatus();
      if (result.status === "success" && result.data) {
        setSwitchStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setSwitchStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setSwitchStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "switch") return;
    void loadSwitchStatus();
  }, [loadSwitchStatus, mode, reloadNonce]);

  const loadPs1Status = useCallback(async () => {
    try {
      const result = await getPs1EmulatorStatus();
      if (result.status === "success" && result.data) {
        setPs1Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setPs1Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setPs1Status({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "ps1") return;
    void loadPs1Status();
  }, [loadPs1Status, mode, reloadNonce]);

  const loadPs2Status = useCallback(async () => {
    try {
      const result = await getPs2EmulatorStatus();
      if (result.status === "success" && result.data) {
        setPs2Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setPs2Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setPs2Status({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "ps2") return;
    void loadPs2Status();
  }, [loadPs2Status, mode, reloadNonce]);

  const loadPs3Status = useCallback(async () => {
    try {
      const result = await getPs3EmulatorStatus();
      if (result.status === "success" && result.data) {
        setPs3Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setPs3Status({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setPs3Status({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "ps3") return;
    void loadPs3Status();
  }, [loadPs3Status, mode, reloadNonce]);

  const loadPspStatus = useCallback(async () => {
    try {
      const result = await getPspEmulatorStatus();
      if (result.status === "success" && result.data) {
        setPspStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setPspStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setPspStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "psp") return;
    void loadPspStatus();
  }, [loadPspStatus, mode, reloadNonce]);

  const loadFcStatus = useCallback(async () => {
    try {
      const result = await getFcEmulatorStatus();
      if (result.status === "success" && result.data) {
        setFcStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setFcStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setFcStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "fc") return;
    void loadFcStatus();
  }, [loadFcStatus, mode, reloadNonce]);

  const loadMdStatus = useCallback(async () => {
    try {
      const result = await getMdEmulatorStatus();
      if (result.status === "success" && result.data) {
        setMdStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setMdStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setMdStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "md") return;
    void loadMdStatus();
  }, [loadMdStatus, mode, reloadNonce]);

  const loadGbaStatus = useCallback(async () => {
    try {
      const result = await getGbaEmulatorStatus();
      if (result.status === "success" && result.data) {
        setGbaStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setGbaStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setGbaStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "gba") return;
    void loadGbaStatus();
  }, [loadGbaStatus, mode, reloadNonce]);

  const load3dsStatus = useCallback(async () => {
    try {
      const result = await get3dsEmulatorStatus();
      if (result.status === "success" && result.data) {
        setThreedsStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setThreedsStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setThreedsStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "3ds") return;
    void load3dsStatus();
  }, [load3dsStatus, mode, reloadNonce]);

  const loadNdsStatus = useCallback(async () => {
    try {
      const result = await getNdsEmulatorStatus();
      if (result.status === "success" && result.data) {
        setNdsStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          ...result.data,
          loaded: true,
        });
      } else {
        setNdsStatus({
          ...EMPTY_SWITCH_EMULATOR_STATUS,
          loaded: true,
          message: String(result.message || "读取模拟器状态失败"),
        });
      }
    } catch (error) {
      setNdsStatus({
        ...EMPTY_SWITCH_EMULATOR_STATUS,
        loaded: true,
        message: String(error),
      });
    }
  }, []);

  useEffect(() => {
    if (mode !== "nds") return;
    void loadNdsStatus();
  }, [loadNdsStatus, mode, reloadNonce]);

  useEffect(() => {
    pendingInitialGridFocusRef.current = true;
    resourcePoolNeedsRefreshRef.current = true;
  }, [props.routeMode, props.routeRequestKey]);

  useEffect(() => {
    if (mode !== "resource_pool") return;
    resourcePoolNeedsRefreshRef.current = true;
  }, [mode]);

  useEffect(() => {
    setActiveCategoryFilter("");
  }, [mode]);

  useEffect(() => {
    if (mode !== "arcade") return;
    setMode(EMULATOR_LIBRARY_MODE_ORDER[0] || "collections");
  }, [mode]);

  useEffect(() => {
    if (mode === "later" || mode === "installed" || mode === "resource_pool") return;
    if (sortMode !== "platform") return;
    setSortMode("default");
  }, [mode, sortMode]);

  useEffect(() => {
    setFilteredVisibleCount(NATIVE_LIBRARY_PAGE_SIZE);
  }, [activeCategoryFilter, activeQuery, mode, props.routeMode, props.routeRequestKey, sortMode]);

  const showNativeVirtualKeyboard = useCallback(() => {
    showSteamDeckKeyboard();
  }, []);

  const hideNativeVirtualKeyboard = useCallback(() => {
    hideSteamDeckKeyboard();
  }, []);

  const promptResourcePoolTextField = useCallback(
    (options: { title: string; description?: string; value: string }) =>
      new Promise<string | null>((resolve) => {
        let settled = false;
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        const Modal = (props: { closeModal?: () => void }) => {
          const [value, setValue] = useState<string>(String(options.value || ""));
          const valueRef = useRef<string>(String(options.value || ""));
          const fieldHostRef = useRef<HTMLDivElement | null>(null);
          const closeTimerRef = useRef<number | null>(null);
          const title = String(options.title || "").trim() || "输入";
          const description = String(options.description || "").trim();

          const syncValue = useCallback((eventOrValue: unknown) => {
            const normalized = getTextFieldValue(eventOrValue);
            valueRef.current = normalized;
            setValue(normalized);
          }, []);

          const commitCurrentValue = useCallback(() => {
            try {
              const input = fieldHostRef.current?.querySelector("input, textarea") as HTMLInputElement | HTMLTextAreaElement | null;
              const normalized = String(input?.value ?? valueRef.current ?? "");
              valueRef.current = normalized;
              setValue(normalized);
              return normalized;
            } catch {
              return String(valueRef.current || "");
            }
          }, []);

          const requestClose = useCallback((nextValue: string | null) => {
            if (closeTimerRef.current !== null) {
              window.clearTimeout(closeTimerRef.current);
            }
            closeTimerRef.current = window.setTimeout(() => {
              closeTimerRef.current = null;
              finish(nextValue);
              props.closeModal?.();
            }, 140);
          }, [props]);

          useEffect(() => {
            const timers = [60, 180, 360, 720].map((delay) => window.setTimeout(() => showNativeVirtualKeyboard(), delay));
            return () => {
              for (const timer of timers) {
                window.clearTimeout(timer);
              }
              if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
              hideNativeVirtualKeyboard();
            };
          }, []);

          return (
            <ConfirmModal
              strTitle={title}
              strOKButtonText="完成"
              strCancelButtonText="取消"
              onOK={() => {
                requestClose(commitCurrentValue());
              }}
              onCancel={() => {
                requestClose(null);
              }}
            >
              <div ref={fieldHostRef}>
                <TextField
                  value={value}
                  label={title}
                  description={description || undefined}
                  bShowClearAction={true}
                  focusOnMount={true}
                  onChange={syncValue}
                  onFocus={() => showNativeVirtualKeyboard()}
                />
              </div>
            </ConfirmModal>
          );
        };

        showModal(<Modal />, undefined, { strTitle: "Freedeck", bNeverPopOut: true });
      }),
    [hideNativeVirtualKeyboard, showNativeVirtualKeyboard],
  );

  const promptResourcePoolPlatform = useCallback(
    (currentValue: string) =>
      new Promise<string | null>((resolve) => {
        let settled = false;
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        const Modal = (props: { closeModal?: () => void }) => (
          <ConfirmModal
            strTitle="选择平台"
            strOKButtonText="关闭"
            strCancelButtonText="取消"
            onOK={() => {
              finish(null);
              props.closeModal?.();
            }}
            onCancel={() => {
              finish(null);
              props.closeModal?.();
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {RESOURCE_POOL_SUBMIT_PLATFORM_OPTIONS.map((option) => (
                <ButtonItem
                  key={option.value}
                  layout="below"
                  onClick={() => {
                    finish(option.value);
                    props.closeModal?.();
                  }}
                >
                  {currentValue === option.value ? `已选：${option.label}` : option.label}
                </ButtonItem>
              ))}
            </div>
          </ConfirmModal>
        );

        showModal(<Modal />, undefined, { strTitle: "选择平台", bNeverPopOut: true });
      }),
    [],
  );

  const promptNativeLibrarySearch = useCallback(
    (initialValue: string) =>
      new Promise<string | null>((resolve) => {
        let settled = false;
        let closeReason: "pending" | "ok" | "cancel" = "pending";
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        const Modal = (props: { closeModal?: () => void }) => {
          const [value, setValue] = useState<string>(String(initialValue || ""));
          const closeTimerRef = useRef<number | null>(null);

          const requestClose = useCallback(() => {
            if (closeTimerRef.current !== null) {
              window.clearTimeout(closeTimerRef.current);
            }
            closeTimerRef.current = window.setTimeout(() => {
              closeTimerRef.current = null;
              props.closeModal?.();
            }, 140);
          }, [props]);

          useEffect(() => {
            const timers = [60, 180, 360, 720].map((delay) => window.setTimeout(() => showNativeVirtualKeyboard(), delay));
            return () => {
              for (const timer of timers) {
                window.clearTimeout(timer);
              }
              if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
              hideNativeVirtualKeyboard();
            };
          }, [hideNativeVirtualKeyboard, showNativeVirtualKeyboard]);

          return (
            <ConfirmModal
              strTitle="搜索游戏"
              strOKButtonText="确定"
              strCancelButtonText="取消"
              onOK={() => {
                closeReason = "ok";
                finish(value);
                requestClose();
              }}
              onCancel={() => {
                closeReason = "cancel";
                finish(null);
                requestClose();
              }}
            >
              <TextField
                value={value}
                label="关键词"
                description="输入游戏名后确认"
                bShowClearAction={true}
                focusOnMount={true}
                onChange={(event) => setValue(getTextFieldValue(event))}
                onFocus={() => showNativeVirtualKeyboard()}
              />
            </ConfirmModal>
          );
        };

        showModal(<Modal />, undefined, {
          strTitle: "搜索游戏",
          bNeverPopOut: true,
          fnOnClose: () => {
            if (closeReason !== "pending") return;
            finish(null);
          },
        });
      }),
    [hideNativeVirtualKeyboard, showNativeVirtualKeyboard],
  );

  const openSortMenu = useCallback(
    (anchor?: EventTarget | null) => {
      let instance: { Hide?: () => void; Show?: () => void } | null = null;
      const close = () => {
        try {
          instance?.Hide?.();
        } catch {
          // ignore
        }
      };
      const selectSortMode = (nextMode: LibrarySortMode) => {
        setSortMode(nextMode);
        close();
      };
      const target = anchor || loadMoreButtonRef.current || libraryContainerRef.current || undefined;
      instance = showContextMenu(
        <Menu label="排序方式" onCancel={close} cancelText="关闭">
          <MenuItem selected={sortMode === "default"} onSelected={() => selectSortMode("default")}>
            默认顺序
          </MenuItem>
          {activeQuery ? (
            <MenuItem selected={sortMode === "relevance"} onSelected={() => selectSortMode("relevance")}>
              相关度
            </MenuItem>
          ) : null}
          <MenuItem selected={sortMode === "title"} onSelected={() => selectSortMode("title")}>
            名称
          </MenuItem>
          <MenuItem selected={sortMode === "size_desc"} onSelected={() => selectSortMode("size_desc")}>
            大小：从大到小
          </MenuItem>
          <MenuItem selected={sortMode === "size_asc"} onSelected={() => selectSortMode("size_asc")}>
            大小：从小到大
          </MenuItem>
          {isPlayLaterMode || isInstalledLibraryMode ? (
            <MenuItem selected={sortMode === "platform"} onSelected={() => selectSortMode("platform")}>
              按平台分类
            </MenuItem>
          ) : null}
        </Menu>,
        target,
      );
      try {
        instance?.Show?.();
      } catch {
        // ignore
      }
    },
    [activeQuery, isInstalledLibraryMode, isPlayLaterMode, sortMode],
  );

  const rawGroups = useMemo(() => (Array.isArray(deferredRawItems) ? deferredRawItems : []), [deferredRawItems]);
  const excludePlatformCategoryTags =
    mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade";
  const availableCategoryFilters = useMemo(() => {
    const values = new Set<string>();
    for (const item of rawGroups) {
      for (const tag of extractCatalogCategoryTags(String(item.categories || ""), {
        excludePlatformTags: excludePlatformCategoryTags,
      })) {
        values.add(tag);
      }
    }
    return Array.from(values.values()).sort((left, right) => left.localeCompare(right, "zh-Hans-CN"));
  }, [excludePlatformCategoryTags, rawGroups]);
  const activeCategoryFilterLabel = activeCategoryFilter || "全部类型";
  const openCategoryFilterMenu = useCallback(
    (anchor?: EventTarget | null) => {
      let instance: { Hide?: () => void; Show?: () => void } | null = null;
      const close = () => {
        try {
          instance?.Hide?.();
        } catch {
          // ignore
        }
      };
      const applyFilter = (nextFilter: string) => {
        setActiveCategoryFilter(nextFilter);
        setSelectedGroupKey("");
        pendingInitialGridFocusRef.current = true;
        close();
      };
      const target = anchor || loadMoreButtonRef.current || libraryContainerRef.current || undefined;
      instance = showContextMenu(
        <Menu label="筛选类型" onCancel={close} cancelText="关闭">
          <MenuItem selected={!activeCategoryFilter} onSelected={() => applyFilter("")}>
            全部类型
          </MenuItem>
          {availableCategoryFilters.map((item) => (
            <MenuItem key={item} selected={activeCategoryFilter === item} onSelected={() => applyFilter(item)}>
              {item}
            </MenuItem>
          ))}
        </Menu>,
        target,
      );
      try {
        instance?.Show?.();
      } catch {
        // ignore
      }
    },
    [activeCategoryFilter, availableCategoryFilters],
  );

  const libraryActionDescriptionMap = useMemo(
    () =>
      isPlayLaterMode && GAMEPAD_BUTTON_X >= 0
        ? ({
            [GAMEPAD_BUTTON_X]: "移除稍后再玩",
          } as Record<number, unknown>)
        : ({} as Record<number, unknown>),
    [isPlayLaterMode],
  );

  const fetchCatalogPageData = useCallback(
    async (requestedPage: number) => {
      if (mode === "collections" && !collectionsSearchActive) {
        return {
          page: 1,
          total: 0,
          incoming: [] as CatalogGroup[],
          stale: false,
          refreshing: false,
        };
      }
      if (mode === "later") {
        const result = await listTianyiPlayLaterItems();
        if (result.status !== "success") {
          throw new Error(result.message || "读取稍后再玩列表失败");
        }
        const rawPlayLaterItems = Array.isArray(result.data?.items) ? result.data?.items : [];
        const normalizedGroups = normalizeCatalogResponseItems(rawPlayLaterItems, "default", "");
        const filteredGroups = filterCatalogGroupsByQuery(normalizedGroups, activeQuery);
        const incoming = sortCatalogGroups(filteredGroups, sortMode, activeQuery);
        return {
          page: 1,
          total: incoming.length,
          incoming,
          stale: false,
          refreshing: false,
        };
      }
      if (mode === "installed") {
        const result = await listTianyiInstalledLibraryItems();
        if (result.status !== "success") {
          throw new Error(result.message || "读取已安装列表失败");
        }
        const rawInstalledItems = Array.isArray(result.data?.items) ? result.data?.items : [];
        const normalizedGroups = normalizeCatalogResponseItems(rawInstalledItems, "default", "");
        const filteredGroups = filterCatalogGroupsByQuery(normalizedGroups, activeQuery);
        const incoming = sortCatalogGroups(filteredGroups, sortMode, activeQuery);
        return {
          page: 1,
          total: incoming.length,
          incoming,
          stale: false,
          refreshing: false,
        };
      }
      const callableFn =
        mode === "resource_pool"
          ? listTianyiResourcePoolCatalog
          : mode === "collections"
          ? listTianyiEmulatorCatalog
          : mode === "switch"
            ? listTianyiSwitchCatalog
            : mode === "ps1"
              ? listTianyiPs1Catalog
              : mode === "ps2"
                ? listTianyiPs2Catalog
                : mode === "ps3"
                  ? listTianyiPs3Catalog
                  : mode === "psp"
                    ? listTianyiPspCatalog
                    : mode === "3ds"
                      ? listTianyi3dsCatalog
                    : mode === "gba"
                      ? listTianyiGbaCatalog
                      : mode === "md"
                        ? listTianyiMdCatalog
                      : mode === "nds"
                        ? listTianyiNdsCatalog
                        : mode === "fc"
                          ? listTianyiFcCatalog
                        : mode === "arcade"
                          ? listTianyiArcadeCatalog
                        : listTianyiCatalog;
      const shouldForceResourcePoolRefresh =
        mode === "resource_pool" && requestedPage === 1 && resourcePoolNeedsRefreshRef.current;
      const result = await callableFn({
        query: String(activeQuery || "").trim(),
        page: requestedPage,
        page_size: pageSize,
        sort_mode: sortMode === "platform" ? "default" : sortMode,
        force_refresh: shouldForceResourcePoolRefresh,
      });
      if (result.status !== "success") {
        throw new Error(result.message || "读取目录失败");
      }
      if (mode === "resource_pool" && requestedPage === 1) {
        resourcePoolNeedsRefreshRef.current = false;
      }
      const data = result.data || { total: 0, page: requestedPage, page_size: pageSize, items: [] as CatalogGroup[] };
      return {
        page: Math.max(1, Number(data.page || requestedPage)),
        total: Math.max(0, Number(data.total || 0)),
        incoming: normalizeCatalogResponseItems(Array.isArray(data.items) ? data.items : [], sortMode, activeQuery),
        stale: Boolean(data.stale),
        refreshing: Boolean(data.refreshing),
      };
    },
    [activeQuery, collectionsSearchActive, mode, pageSize, sortMode],
  );

  const scheduleResourcePoolAutoRefresh = useCallback(
    (attempt: number) => {
      if (resourcePoolAutoRefreshTimerRef.current !== null) {
        window.clearTimeout(resourcePoolAutoRefreshTimerRef.current);
        resourcePoolAutoRefreshTimerRef.current = null;
      }
      const normalizedAttempt = Math.max(1, attempt);
      resourcePoolAutoRefreshAttemptRef.current = normalizedAttempt;
      const expectedSignature = catalogRequestSignatureRef.current;
      resourcePoolAutoRefreshTimerRef.current = window.setTimeout(() => {
        resourcePoolAutoRefreshTimerRef.current = null;
        void (async () => {
          try {
            const refreshed = await fetchCatalogPageData(1);
            if (expectedSignature !== catalogRequestSignatureRef.current) return;
            if (modeRef.current !== "resource_pool") return;
            startTransition(() => {
              setRawItems(refreshed.incoming);
              setPage(refreshed.page);
              setTotal(refreshed.total);
              setErrorMessage("");
            });
            if (refreshed.refreshing && normalizedAttempt < 4) {
              scheduleResourcePoolAutoRefresh(normalizedAttempt + 1);
              return;
            }
            resourcePoolAutoRefreshAttemptRef.current = 0;
          } catch {
            resourcePoolAutoRefreshAttemptRef.current = 0;
          }
        })();
      }, RESOURCE_POOL_REFRESH_POLL_DELAY_MS + (normalizedAttempt - 1) * 400);
    },
    [fetchCatalogPageData],
  );

  const fetchCatalogPage = useCallback(
    async (requestedPage: number, append: boolean) => {
      const prefetched =
        append &&
        prefetchedPageRef.current &&
        prefetchedPageRef.current.signature === catalogRequestSignature &&
        prefetchedPageRef.current.page === requestedPage
          ? prefetchedPageRef.current
          : null;
      const nextPayload = prefetched || (await fetchCatalogPageData(requestedPage));
      const incoming = nextPayload.incoming;
      primeCatalogGroupCovers(incoming, {
        maxCount: append ? pageSize : getLibraryPriorityCoverCount(mode),
        warmPerItem: append ? 1 : 2,
        resolveMissing: true,
      });
      startTransition(() => {
        setRawItems((prev) => (append ? mergeCatalogItems(prev, incoming) : incoming));
        setPage(nextPayload.page);
        setTotal(nextPayload.total);
        setErrorMessage("");
      });
      if (mode === "resource_pool" && !append && nextPayload.page === 1 && nextPayload.refreshing) {
        scheduleResourcePoolAutoRefresh(1);
      } else {
        resourcePoolAutoRefreshAttemptRef.current = 0;
        if (resourcePoolAutoRefreshTimerRef.current !== null) {
          window.clearTimeout(resourcePoolAutoRefreshTimerRef.current);
          resourcePoolAutoRefreshTimerRef.current = null;
        }
      }
      if (prefetched) {
        prefetchedPageRef.current = null;
      }
    },
    [catalogRequestSignature, fetchCatalogPageData, mode, pageSize, scheduleResourcePoolAutoRefresh],
  );

  const openResourcePoolSubmitModal = useCallback(() => {
    const Modal = (props: { closeModal?: () => void }) => {
      const [form, setForm] = useState<ResourcePoolSubmitPayload>({ ...EMPTY_RESOURCE_POOL_SUBMIT_FORM });
      const [showQr, setShowQr] = useState<boolean>(false);
      const [submitting, setSubmitting] = useState<boolean>(false);

      const setField = useCallback((key: keyof ResourcePoolSubmitPayload, value: string) => {
        setForm((current) => ({
          ...current,
          [key]: value,
        }));
      }, []);

      const openTextField = useCallback(
        async (key: keyof ResourcePoolSubmitPayload, title: string, description: string) => {
          if (submitting) return;
          const next = await promptResourcePoolTextField({
            title,
            description,
            value: String(form[key] || ""),
          });
          if (next === null) return;
          setField(key, next);
        },
        [form, promptResourcePoolTextField, setField, submitting],
      );

      const onPickPlatform = useCallback(async () => {
        if (submitting) return;
        const next = await promptResourcePoolPlatform(String(form.platform || ""));
        if (!next) return;
        setField("platform", next);
      }, [form.platform, promptResourcePoolPlatform, setField, submitting]);

      const renderFieldButton = (label: string, value: string, onClick: () => void, placeholder: string) => (
        <DialogButton
          onClick={onClick}
          onOKButton={onClick}
          disabled={submitting}
          style={{
            width: "100%",
            minWidth: "0",
            minHeight: "56px",
            justifyContent: "flex-start",
            padding: "10px 12px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4px", width: "100%" }}>
            <div style={{ fontSize: "12px", fontWeight: 700 }}>{label}</div>
            <div
              style={{
                fontSize: "11px",
                lineHeight: 1.45,
                color: value ? "rgba(235,242,248,0.96)" : "rgba(200,210,220,0.65)",
                whiteSpace: "normal",
                wordBreak: "break-word",
                textAlign: "left",
                width: "100%",
              }}
            >
              {value || placeholder}
            </div>
          </div>
        </DialogButton>
      );

      const onSubmit = useCallback(async () => {
        const normalizedName = String(form.name || "").trim();
        const normalizedPlatform = String(form.platform || "").trim();
        const normalizedShareUrl = String(form.share_url || "").trim();
        if (!normalizedName) {
          toaster.toast({ title: "DeckyStore", body: "请先填写游戏名称" });
          return;
        }
        if (!normalizedPlatform) {
          toaster.toast({ title: "DeckyStore", body: "请先选择所属平台" });
          return;
        }
        if (!normalizedShareUrl) {
          toaster.toast({ title: "DeckyStore", body: "请先填写网盘链接" });
          return;
        }

        setSubmitting(true);
        try {
          const requestPayload: ResourcePoolSubmitPayload = {
            name: normalizedName,
            english_name: String(form.english_name || "").trim(),
            access_code: String(form.access_code || "").trim(),
            share_user_version: String(form.share_user_version || "").trim(),
            platform: normalizedPlatform,
            share_url: normalizedShareUrl,
            executable_name: String(form.executable_name || "").trim(),
          };
          let result: ApiResponse<ResourcePoolSubmitResultData>;
          try {
            result = await submitTianyiResourcePoolEntry(requestPayload);
          } catch (error) {
            const reloaded = await maybeReloadFreedeckBackendForResourcePoolSubmit(error);
            if (!reloaded) throw error;
            result = await submitTianyiResourcePoolEntry(requestPayload);
          }
          if (result.status !== "success") {
            throw new Error(result.message || "写入腾讯文档失败");
          }

          toaster.toast({
            title: "DeckyStore",
            body: String(result.data?.message || "已写入腾讯文档资源池"),
          });

          resourcePoolNeedsRefreshRef.current = true;
          try {
            setLoadingCatalog(true);
            await fetchCatalogPage(1, false);
          } catch (error) {
            toaster.toast({
              title: "DeckyStore",
              body: `已提交成功，但刷新资源池失败：${getErrorMessage(error)}`,
            });
          } finally {
            setLoadingCatalog(false);
          }

          props.closeModal?.();
        } catch (error) {
          toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
        } finally {
          setSubmitting(false);
        }
      }, [fetchCatalogPage, form, props, setLoadingCatalog]);

      return (
        <ConfirmModal
          strTitle="添加游戏"
          strOKButtonText={showQr ? "返回表单" : submitting ? "写入中..." : "确认写入"}
          strCancelButtonText="关闭"
          onOK={() => {
            if (showQr) {
              setShowQr(false);
              return;
            }
            if (submitting) return;
            void onSubmit();
          }}
          onCancel={() => {
            if (submitting) return;
            props.closeModal?.();
          }}
        >
          {showQr ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "center", textAlign: "center" }}>
              <div style={{ fontSize: "12px", lineHeight: 1.5, color: "rgba(226,235,243,0.88)" }}>
                用手机扫码直接填写腾讯文档，填完后返回资源池刷新即可。
              </div>
              <div
                style={{
                  width: "240px",
                  height: "240px",
                  maxWidth: "100%",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.98)",
                  padding: "10px",
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                <img
                  src={RESOURCE_POOL_SUBMIT_QR_IMAGE_URL}
                  alt="资源池添加游戏二维码"
                  loading="eager"
                  decoding="sync"
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "block",
                    objectFit: "contain",
                    imageRendering: "pixelated",
                    background: "#ffffff",
                  }}
                />
              </div>
              <div style={{ fontSize: "11px", lineHeight: 1.45, color: "rgba(190,205,220,0.78)", wordBreak: "break-all" }}>
                {RESOURCE_POOL_PHONE_FORM_URL}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ fontSize: "12px", lineHeight: 1.55, color: "rgba(226,235,243,0.88)" }}>
                当前会直接新增到资源池腾讯文档。建议至少填写名称、平台和网盘链接。
              </div>
              {renderFieldButton("名称", String(form.name || "").trim(), () => void openTextField("name", "名称", "资源池显示的中文名称"), "点击填写中文名称")}
              {renderFieldButton(
                "英文名称",
                String(form.english_name || "").trim(),
                () => void openTextField("english_name", "英文名称", "用于补强封面匹配，可留空"),
                "点击填写英文名称",
              )}
              {renderFieldButton("所属平台", getResourcePoolPlatformLabel(String(form.platform || "")), () => void onPickPlatform(), "点击选择平台")}
              {renderFieldButton(
                "网盘链接",
                String(form.share_url || "").trim(),
                () => void openTextField("share_url", "网盘链接", "当前会写入资源池的网盘链接列"),
                "点击填写分享链接",
              )}
              {renderFieldButton(
                "访问码",
                String(form.access_code || "").trim(),
                () => void openTextField("access_code", "访问码", "如果分享链接有提取码，可在这里填写"),
                "没有可留空",
              )}
              {renderFieldButton(
                "分享用户/版本",
                String(form.share_user_version || "").trim(),
                () => void openTextField("share_user_version", "分享用户/版本", "例如：一苇/1.4.6"),
                "例如：一苇/1.4.6",
              )}
              {renderFieldButton(
                "可执行文件名 / ROM 名称",
                String(form.executable_name || "").trim(),
                () => void openTextField("executable_name", "可执行文件名 / ROM 名称", "PC 填主 EXE，模拟器资源填 ROM 文件名"),
                "没有可留空",
              )}
              <ButtonItem layout="below" onClick={() => setShowQr(true)} disabled={submitting}>
                手机填写
              </ButtonItem>
            </div>
          )}
        </ConfirmModal>
      );
    };

    showModal(<Modal />, undefined, { strTitle: "添加游戏", bNeverPopOut: true });
  }, [fetchCatalogPage, promptResourcePoolPlatform, promptResourcePoolTextField]);

  useEffect(() => {
    prefetchedPageRef.current = null;
    prefetchingPageRef.current = 0;
    resourcePoolAutoRefreshAttemptRef.current = 0;
    if (resourcePoolAutoRefreshTimerRef.current !== null) {
      window.clearTimeout(resourcePoolAutoRefreshTimerRef.current);
      resourcePoolAutoRefreshTimerRef.current = null;
    }
  }, [catalogRequestSignature, props.routeMode, props.routeRequestKey]);

  useEffect(
    () => () => {
      if (resourcePoolAutoRefreshTimerRef.current !== null) {
        window.clearTimeout(resourcePoolAutoRefreshTimerRef.current);
        resourcePoolAutoRefreshTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    const hasVisibleItems = rawItemsRef.current.length > 0;
    const preserveCurrentView = modeRef.current === "resource_pool" && hasVisibleItems;
    setLoadingCatalog(true);
    setErrorMessage("");
    if (!preserveCurrentView) {
      setRawItems([]);
      setPage(1);
      setTotal(0);
      setSelectedGroupKey("");
    }

    void (async () => {
      try {
        await fetchCatalogPage(1, false);
      } catch (error) {
        if (!alive) return;
        setErrorMessage(String(error));
      } finally {
        if (alive) setLoadingCatalog(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [fetchCatalogPage, reloadNonce]);

  useEffect(() => {
    if (activeVisibleTab !== "collections" || collectionsSearchActive) {
      setLoadingCollections(false);
      return;
    }
    let alive = true;
    setLoadingCollections(true);
    setCollectionsErrorMessage("");
    setCollectionEntries(
      EMULATOR_LIBRARY_MODE_ORDER.map((platformMode) => ({
        mode: platformMode,
        title: getNativeLibraryModeMeta(platformMode).platformLabel,
        subtitle: "正在读取目录...",
        total: 0,
        samples: [],
        loading: true,
        loadError: "",
      })),
    );

    void (async () => {
      const totalModes = EMULATOR_LIBRARY_MODE_ORDER.length;
      let finished = 0;
      let successCount = 0;
      const errors: string[] = [];
      const pendingModes = [...EMULATOR_LIBRARY_MODE_ORDER];

      const updateEntry = (entry: EmulatorCollectionEntry) => {
        if (!alive) return;
        setCollectionEntries((current) =>
          current.map((item) => (item.mode === entry.mode ? entry : item)),
        );
      };

      const worker = async () => {
        while (alive) {
          const platformMode = pendingModes.shift();
          if (!platformMode) return;
          try {
            let result: ApiResponse<CatalogListData> | null = null;
            let lastError: unknown = null;
            for (let attempt = 0; attempt < 2; attempt += 1) {
              try {
                result = await emulatorCatalogCallables[platformMode]({
                  query: String(activeQuery || "").trim(),
                  page: 1,
                  page_size: COLLECTION_OVERVIEW_REQUEST_PAGE_SIZE,
                  sort_mode: "default",
                });
                if (result.status === "success") {
                  lastError = null;
                  break;
                }
                lastError = new Error(result.message || `读取 ${getNativeLibraryModeMeta(platformMode).title} 目录失败`);
              } catch (error) {
                lastError = error;
              }
              if (attempt < 1) {
                await new Promise((resolve) => window.setTimeout(resolve, 180));
              }
            }
            if (!result || result.status !== "success") {
              throw lastError || new Error(`读取 ${getNativeLibraryModeMeta(platformMode).title} 目录失败`);
            }
            const data = result.data || { total: 0, items: [] as CatalogGroup[] };
            const totalCount = Math.max(0, Number(data.total || 0));
            const samples = normalizeCatalogResponseItems(Array.isArray(data.items) ? data.items : [], "default", activeQuery);
            successCount += 1;
            updateEntry({
              mode: platformMode,
              title: getNativeLibraryModeMeta(platformMode).platformLabel,
              subtitle: totalCount > 0 ? "" : "目录为空",
              total: totalCount,
              samples,
              loading: false,
              loadError: "",
            });
          } catch (error) {
            const message = String(error || `读取 ${getNativeLibraryModeMeta(platformMode).title} 目录失败`);
            errors.push(message);
            updateEntry({
              mode: platformMode,
              title: getNativeLibraryModeMeta(platformMode).platformLabel,
              subtitle: "读取失败，稍后重试",
              total: 0,
              samples: [],
              loading: false,
              loadError: message,
            });
          } finally {
            finished += 1;
            if (alive && finished >= totalModes) {
              setCollectionsErrorMessage(successCount > 0 ? "" : errors[0] || "读取模拟器目录失败");
              setLoadingCollections(false);
            }
          }
        }
      };

      try {
        await Promise.all(
          Array.from({ length: Math.max(1, Math.min(COLLECTION_FETCH_CONCURRENCY, totalModes)) }, () => worker()),
        );
      } catch (error) {
        if (!alive) return;
        setCollectionsErrorMessage(String(error));
      } finally {
        if (alive && finished >= totalModes) {
          setLoadingCollections(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeQuery, activeVisibleTab, collectionsSearchActive, emulatorCatalogCallables]);

  const filteredGroups = useMemo(() => {
    if (!deferredActiveCategoryFilter) return rawGroups;
    return rawGroups.filter((item) =>
      extractCatalogCategoryTags(String(item.categories || ""), {
        excludePlatformTags: excludePlatformCategoryTags,
      }).includes(deferredActiveCategoryFilter),
    );
  }, [deferredActiveCategoryFilter, excludePlatformCategoryTags, rawGroups]);
  const groups = useMemo(
    () => (deferredActiveCategoryFilter ? filteredGroups.slice(0, filteredVisibleCount) : filteredGroups),
    [deferredActiveCategoryFilter, filteredGroups, filteredVisibleCount],
  );
  const filteredCollectionEntries = useMemo(() => {
    const query = String(activeQuery || "").trim().toLowerCase();
    if (!query) return collectionEntries;
    return collectionEntries.filter((entry) => {
      const haystack = [entry.title, getNativeLibraryModeMeta(entry.mode).title, getNativeLibraryModeMeta(entry.mode).platformLabel]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [activeQuery, collectionEntries]);
  const platformGroupedSections = useMemo(
    () =>
      ((mode === "later" || mode === "installed" || mode === "resource_pool") && sortMode === "platform"
        ? buildPlatformGroupedSections(groups)
        : []),
    [groups, mode, sortMode],
  );
  const platformGroupedPositionMap = useMemo(() => {
    const positions: Record<string, { sectionIndex: number; itemIndex: number }> = {};
    platformGroupedSections.forEach((section, sectionIndex) => {
      section.items.forEach((item, itemIndex) => {
        const key = String(item.group_key || "").trim();
        if (!key) return;
        positions[key] = { sectionIndex, itemIndex };
      });
    });
    return positions;
  }, [platformGroupedSections]);
  const installedCatalogGameIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of panelState.installed?.preview || []) {
      const gameId = String(item?.game_id || "").trim();
      if (gameId) set.add(gameId);
    }
    if (mode === "installed") {
      for (const item of rawGroups) {
        const directGameId = String(item?.game_id || "").trim();
        if (directGameId) set.add(directGameId);
        for (const variant of Array.isArray(item?.variants) ? item.variants : []) {
          const variantGameId = String(variant?.game_id || "").trim();
          if (variantGameId) set.add(variantGameId);
        }
      }
    }
    return set;
  }, [mode, panelState.installed?.preview, rawGroups]);
  const isInstalledCatalogGroup = useCallback(
    (group: CatalogGroup | null | undefined) => {
      if (!group || installedCatalogGameIds.size <= 0) return false;
      const directGameId = String(group.game_id || "").trim();
      if (directGameId && installedCatalogGameIds.has(directGameId)) return true;
      for (const variant of Array.isArray(group.variants) ? group.variants : []) {
        const variantGameId = String(variant?.game_id || "").trim();
        if (variantGameId && installedCatalogGameIds.has(variantGameId)) return true;
      }
      return false;
    },
    [installedCatalogGameIds],
  );
  const selectedGroup = useMemo(
    () => groups.find((item) => item.group_key === selectedGroupKey) || groups[0] || null,
    [groups, selectedGroupKey],
  );
  const selectedCollectionEntry = useMemo(
    () => filteredCollectionEntries.find((entry) => entry.mode === selectedCollectionMode) || filteredCollectionEntries[0] || null,
    [filteredCollectionEntries, selectedCollectionMode],
  );

  useEffect(() => {
    if (!groups.length) {
      if (selectedGroupKey) setSelectedGroupKey("");
      return;
    }
    if (!selectedGroupKey || !groups.some((item) => item.group_key === selectedGroupKey)) {
      setSelectedGroupKey(groups[0].group_key);
    }
  }, [groups, selectedGroupKey]);

  useEffect(() => {
    if (!filteredCollectionEntries.length) {
      if (selectedCollectionMode) setSelectedCollectionMode("");
      return;
    }
    if (!selectedCollectionMode || !filteredCollectionEntries.some((entry) => entry.mode === selectedCollectionMode)) {
      setSelectedCollectionMode(filteredCollectionEntries[0].mode);
    }
  }, [filteredCollectionEntries, selectedCollectionMode]);

  const ensureCover = useCallback(async (item: CatalogGroup | CatalogItem | null | undefined) => {
    if (!item) return;
    const cacheKey = catalogCoverCacheKey(item);
    if (!cacheKey) return;
    if (coverPendingRef.current[cacheKey]) return;
    if (coverMapRef.current[cacheKey]) return;
    if (isCatalogCoverResolveCoolingDown(coverFailureUntilRef.current, cacheKey)) return;

    coverPendingRef.current[cacheKey] = true;
    try {
      const result = await resolveTianyiCatalogCover({
        game_id: String(item.game_id || ""),
        title: String(item.title || ""),
        categories: String(item.categories || ""),
      });
      const nextData = result.data || {
        cover_url: "",
        square_cover_url: "",
        source: "",
        matched_title: "",
        app_id: Number(item.app_id || 0),
        protondb_tier: "",
      };
      const resolvedCover: CatalogCoverData = {
        cover_url: String(nextData.cover_url || ""),
        square_cover_url: String(nextData.square_cover_url || ""),
        source: String(nextData.source || ""),
        matched_title: String(nextData.matched_title || ""),
        app_id: Number(nextData.app_id || item.app_id || 0),
        protondb_tier: String(nextData.protondb_tier || ""),
        cached: Boolean(nextData.cached),
      };
      if (hasPositiveCatalogCoverData(resolvedCover)) {
        if (shouldPersistCatalogCoverItem(item)) {
          persistentEmulatorCoverKeysRef.current[cacheKey] = true;
        }
        warmLibraryCoverCandidates(buildPreferredCoverCandidates(item, resolvedCover, libraryApiBaseUrl), 2);
        delete coverFailureUntilRef.current[cacheKey];
        coverMapRef.current = {
          ...coverMapRef.current,
          [cacheKey]: resolvedCover,
        };
        scheduleCoverMapPatch(cacheKey, resolvedCover);
      } else {
        coverFailureUntilRef.current[cacheKey] = Date.now() + CATALOG_COVER_FAILURE_COOLDOWN_MS;
      }
    } catch {
      coverFailureUntilRef.current[cacheKey] = Date.now() + CATALOG_COVER_FAILURE_COOLDOWN_MS;
    } finally {
      delete coverPendingRef.current[cacheKey];
    }
  }, [libraryApiBaseUrl, scheduleCoverMapPatch]);

  const pumpCoverQueue = useCallback(() => {
    const concurrency = getLibraryCoverResolveConcurrency(mode);
    const delayMs = getLibraryCoverResolveDelayMs(mode);

    while (coverActiveCountRef.current < concurrency && coverQueueRef.current.length > 0) {
      const next = coverQueueRef.current.shift();
      if (!next) continue;

      const cacheKey = catalogCoverCacheKey(next);
      if (!cacheKey) continue;
      delete coverQueuedRef.current[cacheKey];

      if (coverPendingRef.current[cacheKey] || coverMapRef.current[cacheKey]) continue;
      if (isCatalogCoverResolveCoolingDown(coverFailureUntilRef.current, cacheKey)) continue;

      coverActiveCountRef.current += 1;
      void ensureCover(next).finally(() => {
        coverActiveCountRef.current = Math.max(0, coverActiveCountRef.current - 1);
        window.setTimeout(() => {
          pumpCoverQueue();
        }, delayMs);
      });

      if (delayMs > 0) {
        break;
      }
    }
  }, [ensureCover, mode]);

  const enqueueCover = useCallback(
    (item: CatalogGroup | CatalogItem | null | undefined) => {
      if (!item || !shouldResolveCatalogCover(item)) return;
      const cacheKey = catalogCoverCacheKey(item);
      if (!cacheKey) return;
      if (isCatalogCoverResolveCoolingDown(coverFailureUntilRef.current, cacheKey)) return;
      if (coverPendingRef.current[cacheKey] || coverMapRef.current[cacheKey] || coverQueuedRef.current[cacheKey]) return;
      coverQueuedRef.current[cacheKey] = true;
      coverQueueRef.current.push(item);
      pumpCoverQueue();
    },
    [pumpCoverQueue],
  );

  function primeCatalogGroupCovers(
    items: Array<CatalogGroup | CatalogItem | null | undefined>,
    options?: {
      maxCount?: number;
      warmPerItem?: number;
      resolveMissing?: boolean;
    },
  ): void {
    const list = (Array.isArray(items) ? items : []).filter(Boolean) as Array<CatalogGroup | CatalogItem>;
    if (list.length <= 0) return;

    const defaultBatch =
      mode === "switch" || mode === "ps1" || mode === "ps2" || mode === "ps3" || mode === "psp" || mode === "3ds" || mode === "gba" || mode === "nds" || mode === "fc" || mode === "md" || mode === "arcade"
        ? pageSize
        : getLibraryCoverWarmBatch(mode);
    const maxCount = Math.max(1, Math.min(list.length, Number(options?.maxCount || defaultBatch || 0)));
    const warmPerItem = Math.max(1, Math.min(3, Number(options?.warmPerItem || 1)));
    const resolveMissing = options?.resolveMissing !== false;

    for (const item of list.slice(0, maxCount)) {
      if (resolveMissing) {
        enqueueCover(item);
      }
      const cover = coverMapRef.current[catalogCoverCacheKey(item)] || null;
      const candidates = buildPreferredCoverCandidates(item, cover, libraryApiBaseUrl);
      if (candidates.length > 0) {
        warmLibraryCoverCandidates(candidates, warmPerItem);
      }
    }
  }

  useEffect(() => {
    coverQueueRef.current = [];
    coverQueuedRef.current = {};
    pendingCoverMapPatchRef.current = {};
    if (coverFlushTimerRef.current !== null) {
      window.clearTimeout(coverFlushTimerRef.current);
      coverFlushTimerRef.current = null;
    }
  }, [mode, props.routeMode, props.routeRequestKey]);

  useEffect(() => {
    if (activeVisibleTab !== "collections") return;
    const badgeUrls = (Object.keys(COLLECTION_PLATFORM_BADGE_ASSETS) as EmulatorLibraryKind[]).map((badgeMode) =>
      buildCollectionPlatformBadge(badgeMode, libraryApiBaseUrl),
    );
    warmLibraryCoverCandidates(badgeUrls, badgeUrls.length);
  }, [activeVisibleTab, libraryApiBaseUrl]);

  useEffect(() => {
    if (activeVisibleTab !== "collections") return;
    for (const entry of filteredCollectionEntries.slice(0, COLLECTION_VISIBLE_PRIORITY_COUNT)) {
      for (const sample of entry.samples.slice(0, COLLECTION_OVERVIEW_REQUEST_PAGE_SIZE)) {
        enqueueCover(sample);
      }
    }
  }, [activeVisibleTab, enqueueCover, filteredCollectionEntries]);

  const priorityCoverGroups = useMemo(
    () => buildPriorityLibraryCoverGroups(groups, selectedGroup, getLibraryCoverWarmBatch(mode)),
    [groups, mode, selectedGroup],
  );

  useEffect(() => {
    for (const item of priorityCoverGroups) {
      enqueueCover(item);
    }
  }, [enqueueCover, priorityCoverGroups]);

  useEffect(() => {
    const batch = priorityCoverGroups.slice(0, getLibraryPriorityCoverCount(mode));
    if (batch.length <= 0) return;
    const timer = window.setTimeout(() => {
      for (const item of batch) {
        const cover = coverMapRef.current[catalogCoverCacheKey(item)] || null;
        warmLibraryCoverCandidates(
          buildPreferredCoverCandidates(item, cover, libraryApiBaseUrl),
          item.group_key === selectedGroup?.group_key ? 2 : 1,
        );
      }
    }, mode === "resource_pool" ? 80 : 16);
    return () => window.clearTimeout(timer);
  }, [libraryApiBaseUrl, mode, priorityCoverGroups, selectedGroup]);

  useEffect(() => {
    if (!shouldPrefetchCatalogPage(mode)) return;
    if (loadingCatalog || loadingMore) return;
    if (rawItems.length <= 0 || rawItems.length >= total) return;
    const nextPage = page + 1;
    if (prefetchingPageRef.current === nextPage) return;
    if (
      prefetchedPageRef.current &&
      prefetchedPageRef.current.signature === catalogRequestSignature &&
      prefetchedPageRef.current.page === nextPage
    ) {
      return;
    }

    let cancelled = false;
    prefetchingPageRef.current = nextPage;
    void (async () => {
      try {
        const prefetched = await fetchCatalogPageData(nextPage);
        if (cancelled) return;
        primeCatalogGroupCovers(prefetched.incoming, {
          maxCount: pageSize,
          warmPerItem: 1,
          resolveMissing: false,
        });
        prefetchedPageRef.current = {
          signature: catalogRequestSignature,
          page: prefetched.page,
          total: prefetched.total,
          incoming: prefetched.incoming,
        };
      } catch {
        // ignore prefetch failures
      } finally {
        if (prefetchingPageRef.current === nextPage) {
          prefetchingPageRef.current = 0;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    catalogRequestSignature,
    fetchCatalogPageData,
    loadingCatalog,
    loadingMore,
    page,
    pageSize,
    rawItems.length,
    total,
  ]);

  const hasMore = (activeCategoryFilter && filteredGroups.length > groups.length) || rawItems.length < total;

  const onLoadMore = useCallback(async (manual = true) => {
    if (loadingCatalog || loadingMore || !hasMore) return;
    if (manual) loadMoreButtonRef.current?.blur?.();
    if (activeCategoryFilter && filteredGroups.length > groups.length) {
      if (manual) pendingLoadMoreFocusIndexRef.current = groups.length;
      setFilteredVisibleCount((current) => current + NATIVE_LIBRARY_PAGE_SIZE);
      return;
    }
    if (manual) pendingLoadMoreFocusIndexRef.current = groups.length;
    setLoadingMore(true);
    try {
      await fetchCatalogPage(page + 1, true);
    } catch (error) {
      pendingLoadMoreFocusIndexRef.current = -1;
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setLoadingMore(false);
    }
  }, [activeCategoryFilter, fetchCatalogPage, filteredGroups.length, groups.length, hasMore, loadingCatalog, loadingMore, page]);

  const lastAutoPage = useRef("");
  useEffect(() => {
    const node = loadMoreButtonRef.current;
    if (!node || !hasMore || loadingCatalog || loadingMore || !window.IntersectionObserver) return;
    if (activeCategoryFilter && filteredGroups.length < filteredVisibleCount && rawItems.length < total) return;
    const key = JSON.stringify([mode,activeQuery,activeCategoryFilter,sortMode,page,groups.length,reloadNonce]);
    if (lastAutoPage.current === key) return;
    const observer = new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting) || lastAutoPage.current === key) return;
      lastAutoPage.current = key;
      observer.disconnect();
      void onLoadMore(false);
    },{rootMargin:"250px 0px"});
    observer.observe(node);
    return ()=>observer.disconnect();
  }, [hasMore,loadingCatalog,loadingMore,mode,activeQuery,activeCategoryFilter,sortMode,page,groups.length,
      reloadNonce,filteredGroups.length,filteredVisibleCount,rawItems.length,total,onLoadMore]);

  useEffect(() => {
    if (!activeCategoryFilter) return;
    if (loadingCatalog || loadingMore) return;
    if (filteredGroups.length >= filteredVisibleCount) return;
    if (rawItems.length >= total) return;
    if (filterAutofillRef.current) return;

    filterAutofillRef.current = true;
    setLoadingMore(true);
    void (async () => {
      try {
        await fetchCatalogPage(page + 1, true);
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        filterAutofillRef.current = false;
        setLoadingMore(false);
      }
    })();
  }, [activeCategoryFilter, fetchCatalogPage, filteredGroups.length, filteredVisibleCount, loadingCatalog, loadingMore, page, rawItems.length, total]);

  const onOpenInstall = useCallback(
    (group: CatalogGroup) => {
      showModal(
        <NativeLibraryInstallModal
          group={group}
          cover={coverMap[catalogCoverCacheKey(group)] || null}
          proxyBaseUrl={libraryApiBaseUrl}
          settings={panelState.settings}
          switchStatus={switchStatus}
          ps1Status={ps1Status}
          ps2Status={ps2Status}
          ps3Status={ps3Status}
          pspStatus={pspStatus}
          threedsStatus={threedsStatus}
          fcStatus={fcStatus}
          mdStatus={mdStatus}
          gbaStatus={gbaStatus}
          ndsStatus={ndsStatus}
          onSubmitted={() => {
            void loadPanelState();
          }}
        />,
      );
    },
    [coverMap, fcStatus, gbaStatus, libraryApiBaseUrl, loadPanelState, mdStatus, ndsStatus, panelState.settings, ps1Status, ps2Status, ps3Status, pspStatus, switchStatus, threedsStatus],
  );

  const performUninstallInstalledLibraryItem = useCallback(
    async (item: Partial<CatalogItem> | null | undefined) => {
      const gameId = String(item?.game_id || "").trim();
      const installPath = String(item?.install_path || "").trim();
      const title = String(buildCatalogVariantLabel(item) || gameId || "该游戏").trim();
      if (!installPath) {
        toaster.toast({ title: "DeckyStore", body: "安装路径为空，无法卸载" });
        return;
      }
      if (uninstallingInstalledLibraryKey) return;

      const uninstallKey = `${gameId}::${installPath}`;
      setUninstallingInstalledLibraryKey(uninstallKey);
      try {
        const result = await uninstallTianyiInstalledGame({
          game_id: gameId,
          install_path: installPath,
          delete_files: true,
          delete_proton_files: false,
        });
        if (result.status !== "success") {
          throw new Error(result.message || "卸载失败");
        }
        toaster.toast({ title: "DeckyStore", body: `已卸载：${title}` });
        const warning = String(result.data?.warning || "").trim();
        if (warning) {
          toaster.toast({ title: "DeckyStore", body: warning });
        }
        await loadPanelState();
        if (mode === "installed") {
          setLoadingCatalog(true);
          try {
            await fetchCatalogPage(1, false);
          } catch (error) {
            toaster.toast({ title: "DeckyStore", body: `卸载成功，但刷新已安装列表失败：${String(error)}` });
          } finally {
            setLoadingCatalog(false);
          }
        }
        if (Boolean(result.data?.needs_restart)) {
          showRestartSteamPrompt({
            id: `steam-uninstall:${gameId || installPath}`,
            message: `已卸载「${title}」，重启 Steam 后可立即同步库内条目。`,
          });
        }
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setUninstallingInstalledLibraryKey("");
      }
    },
    [fetchCatalogPage, loadPanelState, mode, uninstallingInstalledLibraryKey],
  );

  const onOpenInstalledManage = useCallback(
    (group: CatalogGroup) => {
      showModal(
        <NativeLibraryManageModal
          group={group}
          cover={coverMap[catalogCoverCacheKey(group)] || null}
          proxyBaseUrl={libraryApiBaseUrl}
          uninstallingKey={uninstallingInstalledLibraryKey}
          onUninstall={performUninstallInstalledLibraryItem}
        />,
      );
    },
    [coverMap, libraryApiBaseUrl, performUninstallInstalledLibraryItem, uninstallingInstalledLibraryKey],
  );

  const onRemovePlayLater = useCallback(
    async (group: CatalogGroup | null | undefined) => {
      const itemId = String(group?.play_later_id || group?.variants?.[0]?.play_later_id || group?.group_key || "").trim();
      if (!itemId) return;
      try {
        const result = await removeTianyiPlayLaterItem({ item_id: itemId });
        if (result.status !== "success") {
          throw new Error(result.message || "移除稍后再玩失败");
        }
        const removed = Boolean(result.data?.removed);
        if (!removed) {
          toaster.toast({ title: "DeckyStore", body: String(result.data?.message || "稍后再玩条目不存在") });
          return;
        }
        const removedTitle = String(result.data?.title || group?.title || "该游戏").trim();
        setRawItems((prev) =>
          (Array.isArray(prev) ? prev : []).filter(
            (item) => String(item?.play_later_id || item?.group_key || "").trim() !== itemId,
          ),
        );
        setTotal((current) => Math.max(0, Number(current || 0) - 1));
        if (String(selectedGroupKey || "").trim() === String(group?.group_key || "").trim()) {
          setSelectedGroupKey("");
        }
        toaster.toast({ title: "DeckyStore", body: `已移除稍后再玩：${removedTitle}` });
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      }
    },
    [selectedGroupKey],
  );

  const onPreviewGroup = useCallback(
    (group: CatalogGroup) => {
      setSelectedGroupKey((current) => (current === group.group_key ? current : group.group_key));
      enqueueCover(group);
      warmLibraryCoverCandidates(
        buildPreferredCoverCandidates(group, coverMapRef.current[catalogCoverCacheKey(group)] || null, libraryApiBaseUrl),
        3,
      );
    },
    [enqueueCover, libraryApiBaseUrl],
  );
  const onPreviewCollection = useCallback(
    (entry: EmulatorCollectionEntry) => {
      setSelectedCollectionMode((current) => (current === entry.mode ? current : entry.mode));
    },
    [],
  );
  const focusLibraryTabRow = useCallback(
    (tabId?: NativeLibraryKind) => {
      const classMap = getGamepadTabClassMap();
      if (!classMap || !libraryContainerRef.current) return;
      const tabClass = classMap.Tab;
      if (!tabClass) return;
      const visibleTabId = (tabId || mode) as NativeLibraryKind;

      let target: HTMLElement | null = null;
      if (visibleTabId) {
        const tabTitle = getNativeLibraryTabDisplayTitle(visibleTabId);
        const elements = libraryContainerRef.current.querySelectorAll(`.${tabClass}`);
        for (const element of Array.from(elements)) {
          const item = element as HTMLElement;
          if (String(item.textContent || "").trim() === tabTitle) {
            target = item;
            break;
          }
        }
      }

      if (!target) {
        const activeClass = classMap.Active || classMap.Selected;
        const selector = activeClass ? `.${tabClass}.${activeClass}` : `.${tabClass}`;
        target = libraryContainerRef.current.querySelector(selector) as HTMLElement | null;
      }

      if (target) {
        target.scrollIntoView({ block: "nearest", inline: "nearest" });
        target.focus?.();
      }
    },
    [mode],
  );
  const focusLibraryElement = useCallback((node: HTMLElement | null | undefined) => {
    window.requestAnimationFrame(() => {
      const root = node || null;
      if (!root) return;
      const focusTarget =
        (typeof root.focus === "function" && root.tabIndex >= 0
          ? root
          : (root.querySelector(
              'button, [role="button"], [tabindex]:not([tabindex="-1"]), a[href], input, textarea, select',
            ) as HTMLElement | null)) || root;
      focusTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
      focusTarget.focus?.();
    });
  }, []);
  const focusLibraryGroup = useCallback(
    (group: CatalogGroup | null | undefined) => {
      if (!group) return;
      onPreviewGroup(group);
      focusLibraryElement(cardButtonRefs.current[String(group.group_key || "")] || null);
    },
    [focusLibraryElement, onPreviewGroup],
  );
  const focusLibraryGroupWithRetry = useCallback(
    (group: CatalogGroup | null | undefined, attempt = 0) => {
      if (!group) return;
      const groupKey = String(group.group_key || "").trim();
      if (!groupKey) return;
      setSelectedGroupKey((current) => (current === groupKey ? current : groupKey));
      const currentTarget = groups.find((item) => String(item.group_key || "").trim() === groupKey) || group;
      if (!cardButtonRefs.current[groupKey] && attempt < 6) {
        window.requestAnimationFrame(() => {
          focusLibraryGroupWithRetry(currentTarget, attempt + 1);
        });
        return;
      }
      focusLibraryGroup(currentTarget);
    },
    [focusLibraryGroup, groups],
  );
  const focusCollectionCard = useCallback(
    (entry: EmulatorCollectionEntry | null | undefined) => {
      if (!entry) return;
      onPreviewCollection(entry);
      focusLibraryElement(collectionButtonRefs.current[String(entry.mode || "")] || null);
    },
    [focusLibraryElement, onPreviewCollection],
  );
  const focusLoadMoreButton = useCallback(() => {
    focusLibraryElement(loadMoreButtonRef.current);
  }, [focusLibraryElement]);
  const restoreLibraryFocus = useCallback(
    (delay = 0) => {
      window.setTimeout(() => {
        window.requestAnimationFrame(() => {
          if (collectionsOverviewActive) {
            const collectionTarget = selectedCollectionEntry || filteredCollectionEntries[0] || null;
            if (collectionTarget) {
              focusCollectionCard(collectionTarget);
              return;
            }
            focusLibraryTabRow(mode);
            return;
          }
          const target = selectedGroup || groups[0] || null;
          if (target) {
            focusLibraryGroup(target);
            return;
          }
          if (hasMore && !loadingCatalog) {
            focusLoadMoreButton();
            return;
          }
          focusLibraryTabRow(mode);
        });
      }, Math.max(0, delay));
    },
    [
      filteredCollectionEntries,
      focusCollectionCard,
      focusLibraryGroup,
      focusLibraryTabRow,
      focusLoadMoreButton,
      groups,
      hasMore,
      loadingCatalog,
      collectionsOverviewActive,
      mode,
      selectedCollectionEntry,
      selectedGroup,
    ],
  );
  const openSearchPrompt = useCallback(async () => {
    const next = await promptNativeLibrarySearch(activeQuery);
    if (next === null) {
      restoreLibraryFocus(170);
      return;
    }
    const normalized = String(next || "").trim();
    const nextSortMode: LibrarySortMode = normalized
      ? (sortMode === "default" ? "relevance" : sortMode)
      : (sortMode === "relevance" ? "default" : sortMode);
    const willReload = normalized !== activeQuery || nextSortMode !== sortMode;
    if (willReload) {
      pendingSearchFocusRestoreRef.current = true;
    } else {
      restoreLibraryFocus(170);
    }
    setActiveQuery(normalized);
    setSelectedGroupKey("");
    setPage(1);
    if (nextSortMode !== sortMode) {
      setSortMode(nextSortMode);
    }
  }, [activeQuery, promptNativeLibrarySearch, restoreLibraryFocus, sortMode]);
  useEffect(() => {
    if (props.routeMode !== "search") {
      lastSearchRouteRequestRef.current = "";
      return;
    }
    if (lastSearchRouteRequestRef.current === props.routeRequestKey) return;
    lastSearchRouteRequestRef.current = props.routeRequestKey;
    void openSearchPrompt();
  }, [openSearchPrompt, props.routeMode, props.routeRequestKey]);
  const switchLibraryMode = useCallback(
    (nextMode: NativeLibraryKind, focusTarget: "tab" | "grid" = "tab") => {
      pendingModeGridFocusRef.current = focusTarget === "grid" ? nextMode : null;
      pendingModeTabFocusRef.current = focusTarget === "tab" ? nextMode : null;
      setMode(nextMode);
    },
    [],
  );
  const onOpenSortMenuButton = useCallback(
    (event?: Event | CustomEvent | null) => {
      openSortMenu((event as { currentTarget?: EventTarget | null; target?: EventTarget | null } | null)?.currentTarget || (event as { target?: EventTarget | null } | null)?.target || null);
    },
    [openSortMenu],
  );
  const onOpenSearchButton = useCallback(() => {
    void openSearchPrompt();
  }, [openSearchPrompt]);
  const onOpenFilterButton = useCallback(
    (event?: Event | CustomEvent | null) => {
      openCategoryFilterMenu(
        (event as { currentTarget?: EventTarget | null; target?: EventTarget | null } | null)?.currentTarget ||
          (event as { target?: EventTarget | null } | null)?.target ||
          null,
      );
    },
    [openCategoryFilterMenu],
  );
  const onOpenCollection = useCallback(
    (entry: EmulatorCollectionEntry) => {
      switchLibraryMode(entry.mode, "grid");
    },
    [switchLibraryMode],
  );
  const onReturnToCollections = useCallback(() => {
    if (!isHiddenNativeLibraryMode(mode)) return;
    switchLibraryMode("collections", "grid");
  }, [mode, switchLibraryMode]);
  const onBackFromLibrary = useCallback(() => {
    if (isHiddenNativeLibraryMode(mode)) {
      switchLibraryMode("collections", "grid");
      return;
    }
    try {
      window.history.back();
    } catch {
      // ignore
    }
  }, [mode, switchLibraryMode]);
  const onNavigateCollectionGrid = useCallback(
    (collectionMode: EmulatorLibraryKind, button: number) => {
      const currentIndex = Math.max(
        0,
        filteredCollectionEntries.findIndex((entry) => entry.mode === collectionMode),
      );
      const currentPosition = getCollectionGridVirtualPosition(currentIndex);
      let nextIndex = -1;
      if (button === GamepadButton.DIR_LEFT) {
        let bestColumn = -1;
        filteredCollectionEntries.forEach((_entry, index) => {
          const candidate = getCollectionGridVirtualPosition(index);
          if (candidate.row !== currentPosition.row || candidate.column >= currentPosition.column) return;
          if (candidate.column > bestColumn) {
            bestColumn = candidate.column;
            nextIndex = index;
          }
        });
        if (nextIndex < 0) return true;
      } else if (button === GamepadButton.DIR_RIGHT) {
        let bestColumn = Number.POSITIVE_INFINITY;
        filteredCollectionEntries.forEach((_entry, index) => {
          const candidate = getCollectionGridVirtualPosition(index);
          if (candidate.row !== currentPosition.row || candidate.column <= currentPosition.column) return;
          if (candidate.column < bestColumn) {
            bestColumn = candidate.column;
            nextIndex = index;
          }
        });
        if (nextIndex < 0) return true;
      } else if (button === GamepadButton.DIR_UP) {
        if (currentPosition.row <= 0) {
          focusLibraryTabRow(mode);
          return true;
        }
        let bestDistance = Number.POSITIVE_INFINITY;
        let bestColumn = Number.POSITIVE_INFINITY;
        filteredCollectionEntries.forEach((_entry, index) => {
          const candidate = getCollectionGridVirtualPosition(index);
          if (candidate.row !== currentPosition.row - 1) return;
          const distance = Math.abs(candidate.column - currentPosition.column);
          if (distance < bestDistance || (distance === bestDistance && candidate.column < bestColumn)) {
            bestDistance = distance;
            bestColumn = candidate.column;
            nextIndex = index;
          }
        });
        if (nextIndex < 0) return true;
      } else if (button === GamepadButton.DIR_DOWN) {
        let bestDistance = Number.POSITIVE_INFINITY;
        let bestColumn = Number.POSITIVE_INFINITY;
        filteredCollectionEntries.forEach((_entry, index) => {
          const candidate = getCollectionGridVirtualPosition(index);
          if (candidate.row !== currentPosition.row + 1) return;
          const distance = Math.abs(candidate.column - currentPosition.column);
          if (distance < bestDistance || (distance === bestDistance && candidate.column < bestColumn)) {
            bestDistance = distance;
            bestColumn = candidate.column;
            nextIndex = index;
          }
        });
        if (nextIndex < 0) return true;
      }
      if (nextIndex < 0 || nextIndex >= filteredCollectionEntries.length) return false;
      focusCollectionCard(filteredCollectionEntries[nextIndex] || null);
      return true;
    },
    [filteredCollectionEntries, focusCollectionCard, focusLibraryTabRow, mode],
  );
  const onNavigateGrid = useCallback(
    (group: CatalogGroup, button: number) => {
      if ((mode === "later" || mode === "installed" || mode === "resource_pool") && sortMode === "platform") {
        const currentKey = String(group.group_key || "").trim();
        const position = platformGroupedPositionMap[currentKey];
        if (!position) return false;

        const section = platformGroupedSections[position.sectionIndex];
        const sectionItems = Array.isArray(section?.items) ? section.items : [];
        if (!sectionItems.length) return false;

        const column = position.itemIndex % LIBRARY_GRID_COLUMNS;
        const rowStart = Math.floor(position.itemIndex / LIBRARY_GRID_COLUMNS) * LIBRARY_GRID_COLUMNS;
        const rowEnd = Math.min(rowStart + LIBRARY_GRID_COLUMNS - 1, sectionItems.length - 1);

        if (button === GamepadButton.DIR_LEFT) {
          if (position.itemIndex > rowStart) {
            focusLibraryGroup(sectionItems[position.itemIndex - 1] || null);
          }
          return true;
        }

        if (button === GamepadButton.DIR_RIGHT) {
          if (position.itemIndex < rowEnd) {
            focusLibraryGroup(sectionItems[position.itemIndex + 1] || null);
          }
          return true;
        }

        if (button === GamepadButton.DIR_UP) {
          if (position.itemIndex - LIBRARY_GRID_COLUMNS >= 0) {
            focusLibraryGroup(sectionItems[position.itemIndex - LIBRARY_GRID_COLUMNS] || null);
            return true;
          }
          const previousSection = platformGroupedSections[position.sectionIndex - 1];
          if (!previousSection?.items?.length) {
            focusLibraryTabRow(mode);
            return true;
          }
          const previousItems = previousSection.items;
          const previousLastRowStart =
            Math.floor(Math.max(previousItems.length - 1, 0) / LIBRARY_GRID_COLUMNS) * LIBRARY_GRID_COLUMNS;
          const previousTargetIndex = Math.min(previousLastRowStart + column, previousItems.length - 1);
          focusLibraryGroup(previousItems[Math.max(0, previousTargetIndex)] || null);
          return true;
        }

        if (button === GamepadButton.DIR_DOWN) {
          if (position.itemIndex + LIBRARY_GRID_COLUMNS < sectionItems.length) {
            focusLibraryGroup(sectionItems[position.itemIndex + LIBRARY_GRID_COLUMNS] || null);
            return true;
          }
          const nextSection = platformGroupedSections[position.sectionIndex + 1];
          if (nextSection?.items?.length) {
            const nextTargetIndex = Math.min(column, nextSection.items.length - 1);
            focusLibraryGroup(nextSection.items[Math.max(0, nextTargetIndex)] || null);
            return true;
          }
          if (hasMore && !loadingCatalog) {
            focusLoadMoreButton();
            return true;
          }
          return true;
        }
      }

      let nextIndex = -1;
      const currentIndex = groups.findIndex((item) => item.group_key === group.group_key);
      if (currentIndex < 0) return false;
      const { rowStart, rowEnd } = getFixedGridRowBounds(currentIndex, groups.length, LIBRARY_GRID_COLUMNS);
      if (button === GamepadButton.DIR_LEFT) {
        if (currentIndex > rowStart) {
          nextIndex = currentIndex - 1;
        } else {
          return true;
        }
      } else if (button === GamepadButton.DIR_RIGHT) {
        if (currentIndex < rowEnd) {
          nextIndex = currentIndex + 1;
        } else {
          return true;
        }
      } else if (button === GamepadButton.DIR_UP) {
        const targetIndex = findFixedGridVerticalTargetIndex(currentIndex, groups.length, LIBRARY_GRID_COLUMNS, "up");
        if (targetIndex >= 0) {
          nextIndex = targetIndex;
        } else {
          focusLibraryTabRow(mode);
          return true;
        }
      } else if (button === GamepadButton.DIR_DOWN) {
        const lastRowStart = Math.floor(Math.max(groups.length - 1, 0) / LIBRARY_GRID_COLUMNS) * LIBRARY_GRID_COLUMNS;
        if (currentIndex >= lastRowStart && hasMore && !loadingCatalog) {
          focusLoadMoreButton();
          return true;
        }
        const targetIndex = findFixedGridVerticalTargetIndex(currentIndex, groups.length, LIBRARY_GRID_COLUMNS, "down");
        if (targetIndex >= 0) {
          nextIndex = targetIndex;
        } else {
          if (nextIndex < 0 && hasMore && !loadingCatalog) {
            focusLoadMoreButton();
            return true;
          }
          return true;
        }
      }
      if (nextIndex < 0 || nextIndex >= groups.length) return false;
      focusLibraryGroup(groups[nextIndex]);
      return true;
    },
    [
      focusLibraryGroup,
      focusLibraryTabRow,
      focusLoadMoreButton,
      groups,
      hasMore,
      loadingCatalog,
      mode,
      platformGroupedPositionMap,
      platformGroupedSections,
      sortMode,
    ],
  );
  const onGridButtonDown = useCallback(
    (_group: CatalogGroup, button: number) => {
      if (mode === "later" && button === GAMEPAD_BUTTON_X) {
        void onRemovePlayLater(_group);
        return true;
      }
      if (isSearchButtonPressed(button)) {
        onOpenSearchButton();
        return true;
      }
      if (button === GamepadButton.START) {
        onOpenFilterButton();
        return true;
      }
      if (button === GamepadButton.BUMPER_LEFT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "prev"), "grid");
        return true;
      }
      if (button === GamepadButton.BUMPER_RIGHT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "next"), "grid");
        return true;
      }
      return false;
    },
    [mode, onOpenFilterButton, onRemovePlayLater, switchLibraryMode],
  );
  const onCollectionButtonDown = useCallback(
    (_collectionMode: EmulatorLibraryKind, button: number) => {
      if (isSearchButtonPressed(button)) {
        onOpenSearchButton();
        return true;
      }
      if (button === GamepadButton.BUMPER_LEFT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "prev"), "grid");
        return true;
      }
      if (button === GamepadButton.BUMPER_RIGHT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "next"), "grid");
        return true;
      }
      return false;
    },
    [mode, onOpenSearchButton, switchLibraryMode],
  );
  const onLoadMoreButtonDown = useCallback(
    (button: number) => {
      if (isSearchButtonPressed(button)) {
        onOpenSearchButton();
        return true;
      }
      if (button === GamepadButton.START) {
        onOpenFilterButton();
        return true;
      }
      if (button === GamepadButton.BUMPER_LEFT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "prev"), "grid");
        return true;
      }
      if (button === GamepadButton.BUMPER_RIGHT) {
        switchLibraryMode(getAdjacentNativeLibraryMode(mode, "next"), "grid");
        return true;
      }
      return false;
    },
    [mode, onOpenFilterButton, onOpenSearchButton, switchLibraryMode],
  );
  const onLoadMoreButtonDirection = useCallback(
    (button: number) => {
      if (button === GamepadButton.DIR_LEFT || button === GamepadButton.DIR_RIGHT) return true;
      if (button !== GamepadButton.DIR_UP) return false;
      focusLibraryGroup(selectedGroup || groups[groups.length - 1] || null);
      return true;
    },
    [focusLibraryGroup, groups, selectedGroup],
  );
  const renderLibraryBody = useCallback(
    (tabMode: NativeLibraryKind) => {
      const visibleTabMode = mode;
      const onOpenCard = tabMode === "installed" ? onOpenInstalledManage : onOpenInstall;
      const isCollectionOverview = tabMode === "collections" && collectionsOverviewActive;
      const currentLoading = isCollectionOverview ? loadingCollections : loadingCatalog;
      const currentErrorMessage = isCollectionOverview ? collectionsErrorMessage : errorMessage;
      const showCollectionEmpty = filteredCollectionEntries.length === 0;
      const showBlockingCollectionLoading = isCollectionOverview && currentLoading && filteredCollectionEntries.length === 0;
      const showBlockingCatalogLoading = !isCollectionOverview && currentLoading && groups.length === 0;

      return (
        <div className="freedeck-library-tab-pane">
          {tabMode === visibleTabMode ? (
            <>
              <div className="freedeck-library-grid-stage">
                {showBlockingCollectionLoading || showBlockingCatalogLoading ? (
                  <div className="freedeck-library-loading">
                    <FreedeckLoadingIndicator text="正在加载目录..." minHeight={220} padding="48px 16px" />
                  </div>
                ) : currentErrorMessage ? (
                  <div className="freedeck-library-empty">{`加载失败：${currentErrorMessage}`}</div>
                ) : isCollectionOverview ? (
                  showCollectionEmpty ? (
                    <div className="freedeck-library-empty">
                      {activeQuery ? `没有找到与“${activeQuery}”匹配的模拟器游戏。` : "当前没有可展示的模拟器目录。"}
                    </div>
                  ) : (
                    <div className="freedeck-library-collection-stage">
                      <div className="freedeck-library-collection-grid">
                        {filteredCollectionEntries.map((entry, index) => (
                          <NativeLibraryCollectionCard
                            key={`collection:${entry.mode}`}
                            entry={entry}
                            gridIndex={index}
                            priority={index < COLLECTION_VISIBLE_PRIORITY_COUNT || selectedCollectionEntry?.mode === entry.mode}
                            coverMap={coverMap}
                            proxyBaseUrl={libraryApiBaseUrl}
                            onCancel={onBackFromLibrary}
                            buttonRef={(node) => {
                              collectionButtonRefs.current[entry.mode] = node;
                            }}
                            onNavigate={onNavigateCollectionGrid}
                            onButtonDown={onCollectionButtonDown}
                            onSearch={onOpenSearchButton}
                            onPreview={onPreviewCollection}
                            onOpen={onOpenCollection}
                          />
                        ))}
                      </div>
                    </div>
                  )
                ) : groups.length === 0 ? (
                  <div className="freedeck-library-empty">
                    {tabMode === "later"
                      ? activeQuery
                        ? `稍后再玩里没有找到与“${activeQuery}”匹配的游戏。`
                        : "还没有加入任何“稍后再玩”游戏。打开安装弹窗后点击“添加到稍后再玩”即可收藏。"
                      : tabMode === "installed"
                        ? activeQuery
                          ? `已安装列表里没有找到与“${activeQuery}”匹配的游戏。`
                          : "当前还没有可展示的已安装游戏。"
                      : activeQuery
                        ? `没有找到与“${activeQuery}”匹配的资源。`
                        : activeCategoryFilter
                          ? `当前筛选“${activeCategoryFilterLabel}”下暂无已加载资源。`
                          : "当前目录为空。"}
                  </div>
                ) : (mode === "later" || mode === "installed" || mode === "resource_pool") && sortMode === "platform" ? (
                  <div className="freedeck-library-platform-sections">
                    {platformGroupedSections.map((section) => (
                      <div key={`section:${section.mode}`} className="freedeck-library-platform-section">
                        <div className="freedeck-library-platform-section-title">{section.title}</div>
                        <div className="freedeck-library-grid">
                          {section.items.map((group, sectionIndex) => {
                            const globalIndex = groups.findIndex((item) => item.group_key === group.group_key);
                            return (
                              <NativeLibraryGridCard
                                key={`${mode}:${group.group_key}`}
                                group={group}
                                mode={resolveCatalogLibraryMode(group)}
                                gridIndex={sectionIndex}
                                priority={
                                  globalIndex >= 0 &&
                                  (globalIndex < getLibraryPriorityCoverCount(mode) || selectedGroup?.group_key === group.group_key)
                                }
                                installed={isInstalledCatalogGroup(group)}
                                cover={coverMap[catalogCoverCacheKey(group)] || null}
                                proxyBaseUrl={libraryApiBaseUrl}
                                onCancel={onBackFromLibrary}
                                buttonRef={(node) => {
                                  cardButtonRefs.current[group.group_key] = node;
                                }}
                                onNavigate={onNavigateGrid}
                                onButtonDown={onGridButtonDown}
                                onSort={onOpenSortMenuButton}
                                onSearch={onOpenSearchButton}
                                onFilter={onOpenFilterButton}
                                actionDescriptionMap={libraryActionDescriptionMap}
                                onPreview={onPreviewGroup}
                                onOpen={onOpenCard}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {hasMore ? (
                      <div className="freedeck-library-grid">
                        <NativeLibraryLoadMoreCard
                          loading={loadingMore}
                          onCancel={onBackFromLibrary}
                          buttonRef={(node) => {
                            loadMoreButtonRef.current = node;
                          }}
                          onOpen={() => void onLoadMore()}
                          onSort={onOpenSortMenuButton}
                          onSearch={onOpenSearchButton}
                          onFilter={onOpenFilterButton}
                          actionDescriptionMap={libraryActionDescriptionMap}
                          onDirection={onLoadMoreButtonDirection}
                          onButtonDown={onLoadMoreButtonDown}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="freedeck-library-grid">
                    {groups.map((group, index) => (
                      <NativeLibraryGridCard
                        key={`${mode}:${group.group_key}`}
                        group={group}
                        mode={
                          tabMode === "later" ||
                          tabMode === "installed" ||
                          tabMode === "resource_pool" ||
                          collectionsSearchActive
                            ? resolveCatalogLibraryMode(group)
                            : mode
                        }
                        gridIndex={index}
                        priority={index < getLibraryPriorityCoverCount(mode) || selectedGroup?.group_key === group.group_key}
                        installed={isInstalledCatalogGroup(group)}
                        cover={coverMap[catalogCoverCacheKey(group)] || null}
                        proxyBaseUrl={libraryApiBaseUrl}
                        onCancel={onBackFromLibrary}
                        buttonRef={(node) => {
                          cardButtonRefs.current[group.group_key] = node;
                        }}
                        onNavigate={onNavigateGrid}
                        onButtonDown={onGridButtonDown}
                        onSort={onOpenSortMenuButton}
                        onSearch={onOpenSearchButton}
                        onFilter={onOpenFilterButton}
                        actionDescriptionMap={libraryActionDescriptionMap}
                        onPreview={onPreviewGroup}
                        onOpen={onOpenCard}
                      />
                    ))}
                    {hasMore ? (
                      <NativeLibraryLoadMoreCard
                        loading={loadingMore}
                        onCancel={onBackFromLibrary}
                        buttonRef={(node) => {
                          loadMoreButtonRef.current = node;
                        }}
                        onOpen={() => void onLoadMore()}
                        onSort={onOpenSortMenuButton}
                        onSearch={onOpenSearchButton}
                        onFilter={onOpenFilterButton}
                        actionDescriptionMap={libraryActionDescriptionMap}
                        onDirection={onLoadMoreButtonDirection}
                        onButtonDown={onLoadMoreButtonDown}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div />
          )}
        </div>
      );
    },
    [
      activeCategoryFilter,
      activeCategoryFilterLabel,
      activeQuery,
      cardButtonRefs,
      collectionButtonRefs,
      collectionEntries,
      collectionsOverviewActive,
      collectionsSearchActive,
      collectionsErrorMessage,
      coverMap,
      errorMessage,
      filteredCollectionEntries,
      groups,
      hasMore,
      isInstalledCatalogGroup,
      libraryActionDescriptionMap,
      libraryApiBaseUrl,
      loadingCatalog,
      loadingCollections,
      loadingMore,
      onCollectionButtonDown,
      onNavigateCollectionGrid,
      onLoadMore,
      onLoadMoreButtonDown,
      onLoadMoreButtonDirection,
      onOpenCollection,
      onOpenFilterButton,
      onNavigateGrid,
      onOpenSearchButton,
      onOpenSortMenuButton,
      onGridButtonDown,
      onOpenInstall,
      onOpenInstalledManage,
      onPreviewCollection,
      onPreviewGroup,
      openResourcePoolSubmitModal,
      onBackFromLibrary,
      onReturnToCollections,
      platformGroupedSections,
      mode,
      selectedCollectionEntry?.mode,
      selectedGroup?.group_key,
      sortMode,
    ],
  );
  const libraryTabs = useMemo(
    () =>
      visibleLibraryTabs.map((tabMode) => ({
        id: tabMode,
        title: isHiddenNativeLibraryMode(tabMode)
          ? getNativeLibraryModeMeta(tabMode).platformLabel
          : getNativeLibraryModeMeta(tabMode).title,
        content: renderLibraryBody(tabMode),
        footer:
          tabMode === "collections" && collectionsOverviewActive
            ? {
                onCancelActionDescription: "返回",
                onCancelButton: onBackFromLibrary,
                onOptionsButton: onOpenSearchButton,
                onOptionsActionDescription: "搜索",
                onButtonDown: (event: Event | CustomEvent) => {
                  const button = Number((event as { detail?: { button?: number } })?.detail?.button || 0);
                  const handled = onCollectionButtonDown(
                    selectedCollectionEntry?.mode || filteredCollectionEntries[0]?.mode || EMULATOR_LIBRARY_MODE_ORDER[0],
                    button,
                  );
                  if (!handled) return;
                  (event as { preventDefault?: () => void; stopPropagation?: () => void })?.preventDefault?.();
                  (event as { preventDefault?: () => void; stopPropagation?: () => void })?.stopPropagation?.();
                },
              }
            : {
                actionDescriptionMap: libraryActionDescriptionMap,
                onCancelActionDescription: "返回",
                onCancelButton: onBackFromLibrary,
                onSecondaryButton: onOpenSortMenuButton,
                onSecondaryActionDescription: "排序",
                onOptionsButton: onOpenSearchButton,
                onOptionsActionDescription: "搜索",
                onMenuButton: onOpenFilterButton,
                onMenuActionDescription: `筛选：${activeCategoryFilterLabel}`,
                onButtonDown: (event: Event | CustomEvent) => {
                  const handled = onLoadMoreButtonDown(Number((event as { detail?: { button?: number } })?.detail?.button || 0));
                  if (!handled) return;
                  (event as { preventDefault?: () => void; stopPropagation?: () => void })?.preventDefault?.();
                  (event as { preventDefault?: () => void; stopPropagation?: () => void })?.stopPropagation?.();
                },
              },
      })),
    [
      activeCategoryFilterLabel,
      collectionsOverviewActive,
      filteredCollectionEntries,
      libraryActionDescriptionMap,
      mode,
      onBackFromLibrary,
      onCollectionButtonDown,
      onLoadMoreButtonDown,
      onOpenFilterButton,
      onOpenSearchButton,
      onOpenSortMenuButton,
      renderLibraryBody,
      selectedCollectionEntry?.mode,
      visibleLibraryTabs,
    ],
  );
  const onShowLibraryTab = useCallback(
    (tabId: string) => {
      const nextMode: NativeLibraryKind = visibleLibraryTabs.includes(tabId as NativeLibraryKind)
        ? (tabId as NativeLibraryKind)
        : "library";
      switchLibraryMode(nextMode, "grid");
    },
    [switchLibraryMode, visibleLibraryTabs],
  );
  const nativeLibraryTabCss = useMemo(() => {
    const classMap = getGamepadTabClassMap();
    const scope = ".freedeck-native-library";
    const pageInnerSelector = classMap?.GamepadTabbedPage ? `.${classMap.GamepadTabbedPage}` : `[class*="GamepadTabbedPage"]`;
    const headerInnerSelector = classMap?.TabHeaderRowWrapper
      ? `.${classMap.TabHeaderRowWrapper}`
      : `[class*="TabHeaderRowWrapper"]`;
    const tabsRowInnerSelector = classMap?.TabsRowScroll ? `.${classMap.TabsRowScroll}` : `[class*="TabsRowScroll"]`;
    const tabsInnerSelector = classMap?.TabRowTabs ? `.${classMap.TabRowTabs}` : `[class*="TabRowTabs"]`;
    const pageSelector = `${scope} ${pageInnerSelector}`;
    const headerSelector = `${scope} ${headerInnerSelector}`;
    const tabsRowSelector = `${scope} ${tabsRowInnerSelector}`;
    const tabsSelector = `${scope} ${tabsInnerSelector}`;
    const contentScrollSelector = classMap?.TabContentsScroll
      ? `${scope} .${classMap.TabContentsScroll}`
      : `${scope} [class*="TabContentsScroll"]`;
    const contentSelector = classMap?.TabContents
      ? `${scope} .${classMap.TabContents}`
      : `${scope} [class*="TabContents"]`;

    return `
      ${pageSelector} {
        min-height: 100%;
        display: flex;
        flex-direction: column;
      }
      ${headerSelector} {
        box-sizing: border-box;
        width: 100%;
        padding: 4px 0 10px;
        overflow: visible;
      }
      ${tabsRowSelector},
      ${tabsSelector} {
        width: 100%;
        overflow: visible;
      }
      ${contentScrollSelector} {
        flex: 1 1 auto;
        min-height: 0 !important;
        height: auto !important;
        max-height: none !important;
        overflow-y: auto !important;
        scrollbar-gutter: stable both-edges !important;
        padding-bottom: 28px !important;
      }
      ${contentSelector} {
        flex: 1 1 auto;
        min-height: 100% !important;
        margin-top: 0 !important;
      }
    `;
  }, []);

  useEffect(() => {
    const container = libraryContainerRef.current;
    if (!container) return;
    const enabled = isHiddenNativeLibraryMode(mode);
    const apply = () => applyNativeLibraryEmulatorTabVisualStyles(container, enabled);
    apply();
    const observer = new MutationObserver(() => apply());
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      applyNativeLibraryEmulatorTabVisualStyles(container, false);
    };
  }, [mode, visibleLibraryTabs]);

  useEffect(() => {
    if (pendingModeTabFocusRef.current !== mode) return;
    pendingModeTabFocusRef.current = null;
    window.requestAnimationFrame(() => focusLibraryTabRow(mode));
  }, [focusLibraryTabRow, mode]);

  useEffect(() => {
    if (pendingModeGridFocusRef.current !== mode) return;
    if (collectionsOverviewActive) {
      if (loadingCollections) return;
      const collectionTarget = selectedCollectionEntry || filteredCollectionEntries[0] || null;
      if (collectionTarget) {
        if (!collectionButtonRefs.current[String(collectionTarget.mode || "")]) {
          window.requestAnimationFrame(() => {
            if (pendingModeGridFocusRef.current === mode) {
              focusCollectionCard(collectionTarget);
            }
          });
          return;
        }
        pendingModeGridFocusRef.current = null;
        window.requestAnimationFrame(() => focusCollectionCard(collectionTarget));
      } else {
        pendingModeGridFocusRef.current = null;
        window.requestAnimationFrame(() => focusLibraryTabRow(mode));
      }
      return;
    }
    if (loadingCatalog) return;
    const target = selectedGroup || groups[0] || null;
    if (target) {
      if (!cardButtonRefs.current[String(target.group_key || "")]) {
        window.requestAnimationFrame(() => {
          if (pendingModeGridFocusRef.current === mode) {
            focusLibraryGroup(target);
          }
        });
        return;
      }
      pendingModeGridFocusRef.current = null;
      window.requestAnimationFrame(() => focusLibraryGroup(target));
    } else {
      pendingModeGridFocusRef.current = null;
      window.requestAnimationFrame(() => focusLibraryTabRow(mode));
    }
  }, [
    collectionsOverviewActive,
    filteredCollectionEntries,
    focusCollectionCard,
    focusLibraryGroup,
    focusLibraryTabRow,
    groups,
    loadingCatalog,
    loadingCollections,
    mode,
    selectedCollectionEntry,
    selectedGroup,
  ]);

  useEffect(() => {
    if (!pendingInitialGridFocusRef.current) return;
    if (collectionsOverviewActive) {
      if (loadingCollections) return;
      pendingInitialGridFocusRef.current = false;
      const collectionTarget = filteredCollectionEntries[0] || null;
      if (collectionTarget) {
        window.requestAnimationFrame(() => focusCollectionCard(collectionTarget));
        return;
      }
      window.requestAnimationFrame(() => focusLibraryTabRow(mode));
      return;
    }
    if (loadingCatalog) return;
    pendingInitialGridFocusRef.current = false;
    const target = groups[0] || null;
    if (target) {
      window.requestAnimationFrame(() => focusLibraryGroup(target));
      return;
    }
    if (hasMore) {
      window.requestAnimationFrame(() => focusLoadMoreButton());
      return;
    }
    window.requestAnimationFrame(() => focusLibraryTabRow(mode));
  }, [
    collectionsOverviewActive,
    filteredCollectionEntries,
    focusCollectionCard,
    focusLibraryGroup,
    focusLibraryTabRow,
    focusLoadMoreButton,
    groups,
    hasMore,
    loadingCatalog,
    loadingCollections,
    mode,
  ]);

  useEffect(() => {
    if (!pendingSearchFocusRestoreRef.current) return;
    if ((collectionsOverviewActive && loadingCollections) || (!collectionsOverviewActive && loadingCatalog)) return;
    pendingSearchFocusRestoreRef.current = false;
    restoreLibraryFocus();
  }, [collectionsOverviewActive, loadingCatalog, loadingCollections, restoreLibraryFocus]);

  useEffect(() => {
    const pendingIndex = Math.max(-1, Number(pendingLoadMoreFocusIndexRef.current || -1));
    if (pendingIndex < 0) return;
    const target = groups[pendingIndex] || null;
    if (target) {
      pendingLoadMoreFocusIndexRef.current = -1;
      window.requestAnimationFrame(() => focusLibraryGroupWithRetry(target));
      return;
    }
    if (loadingCatalog || loadingMore) return;
    if (pendingIndex >= groups.length) return;
    pendingLoadMoreFocusIndexRef.current = -1;
    if (hasMore) {
      window.requestAnimationFrame(() => focusLoadMoreButton());
      return;
    }
    window.requestAnimationFrame(() => focusLibraryGroupWithRetry(selectedGroup || groups[groups.length - 1] || null));
  }, [focusLibraryGroupWithRetry, focusLoadMoreButton, groups, hasMore, loadingCatalog, loadingMore, selectedGroup]);

  return (
    <div
      ref={libraryContainerRef}
      className={`freedeck-native-library${isHiddenNativeLibraryMode(mode) ? " freedeck-native-library-emulator-tabs" : ""}`}
      style={{ display: "flex", flexDirection: "column", minHeight: "100%", boxSizing: "border-box" }}
    >
      <style>{`
        .freedeck-native-library {
          position: relative;
          isolation: isolate;
          overflow-x: hidden;
          padding: 40px 0 20px;
          color: #e5edf5;
          background: transparent;
        }
        .freedeck-native-library::before {
          content: "";
          position: absolute;
          inset: 40px 0 0;
          background: linear-gradient(180deg, rgba(4, 9, 15, 0.94) 0%, rgba(9, 18, 28, 0.97) 26%, rgba(10, 21, 33, 0.985) 100%);
          pointer-events: none;
          z-index: 0;
        }
        .freedeck-native-library .freedeck-native-library-surface {
          position: relative;
          z-index: 1;
          display: flex;
          flex: 1;
          flex-direction: column;
          min-height: 100%;
        }
        .freedeck-native-library .freedeck-library-tab-pane {
          width: 100%;
        }
        .freedeck-native-library .freedeck-library-grid-stage {
          width: 100%;
          max-width: 806px;
          margin: 0 auto;
          padding: 0 4px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .freedeck-native-library .freedeck-library-collection-stage {
          width: 100%;
          max-width: 752px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 0;
        }
        .freedeck-native-library .freedeck-library-collection-grid {
          display: grid;
          grid-template-columns: repeat(4, 176px);
          column-gap: 16px;
          row-gap: 16px;
          width: 100%;
          max-width: 100%;
          margin: 0;
          padding: 0 0 20px;
          justify-content: center;
        }
        .freedeck-native-library .freedeck-library-collection-card {
          width: 176px;
          height: 176px;
          min-width: 0;
          position: relative;
          isolation: isolate;
        }
        .freedeck-native-library .freedeck-library-collection-card:nth-child(5) {
          grid-column: auto;
        }
        .freedeck-native-library .freedeck-library-collection-card:nth-child(6) {
          grid-column: auto;
        }
        .freedeck-native-library .freedeck-library-collection-card > div {
          width: 176px !important;
          height: 176px !important;
          min-height: 176px !important;
          max-height: 176px !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        .freedeck-native-library .freedeck-library-collection-card-button {
          position: relative;
          z-index: 1;
          transform: none;
          transition: none;
          filter: brightness(1);
        }
        .freedeck-native-library .freedeck-library-collection-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} {
          z-index: 8;
          transform: none;
          filter: brightness(1);
        }
        .freedeck-native-library .freedeck-library-collection-card-frame {
          position: relative;
          width: 100%;
          height: 176px;
          overflow: visible;
        }
        .freedeck-native-library .freedeck-library-collection-card-backdrop {
          display: none;
        }
        .freedeck-native-library .freedeck-resource-pool-fab-shell {
          position: fixed;
          right: max(18px, calc(env(safe-area-inset-right) + 18px));
          bottom: max(48px, calc(env(safe-area-inset-bottom) + 48px));
          z-index: 220;
          width: auto;
          max-width: calc(100vw - 36px);
        }
        .freedeck-native-library .freedeck-resource-pool-fab-shell > div {
          width: auto !important;
          min-width: 0 !important;
        }
        .freedeck-native-library .freedeck-resource-pool-fab {
          min-width: 136px;
          min-height: 48px;
          padding: 0 18px;
          border-radius: 999px !important;
          background: linear-gradient(180deg, rgba(33, 45, 61, 0.74) 0%, rgba(18, 28, 40, 0.7) 100%);
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 14px 34px rgba(5, 16, 30, 0.34), inset 0 1px 0 rgba(255,255,255,0.08);
          backdrop-filter: blur(18px) saturate(148%);
          -webkit-backdrop-filter: blur(18px) saturate(148%);
          white-space: nowrap;
        }
        .freedeck-native-library .freedeck-resource-pool-fab:hover {
          filter: brightness(1.05);
        }
        .freedeck-native-library .freedeck-library-collection-card-surface {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          box-shadow: 0 12px 18px rgba(0, 0, 0, 0.2), inset 0 0 0 1px rgba(255,255,255,0.08);
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic {
          position: absolute;
          left: 50%;
          top: 44.5%;
          width: 188px;
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          column-gap: 10px;
          row-gap: 16px;
          align-content: start;
          justify-content: center;
          justify-items: center;
          overflow: visible;
          transform-origin: center center;
          transform: translate3d(-50%, -50%, 0) perspective(760px) rotateX(62deg) rotateZ(-35deg) scale(1.52);
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic::after {
          content: "";
          position: absolute;
          inset: -8px;
          background: linear-gradient(180deg, rgba(8, 12, 18, 0.08), rgba(8, 12, 18, 0.18));
          mix-blend-mode: multiply;
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic-tile {
          position: relative;
          width: 100%;
          height: auto;
          aspect-ratio: 0.68 / 1;
          justify-self: center;
          align-self: start;
          overflow: hidden;
          box-shadow:
            0 12px 18px rgba(0, 0, 0, 0.32),
            0 4px 8px rgba(0, 0, 0, 0.18),
            inset 0 0 0 1px rgba(255,255,255,0.14);
          filter: brightness(0.97) contrast(0.94);
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic-tile.is-static {
          background:
            linear-gradient(180deg, rgba(255,255,255,0.2), rgba(255,255,255,0.04)),
            linear-gradient(135deg, rgba(255,255,255,0.08), rgba(10,16,22,0.06));
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic-image {
          width: 100%;
          height: 100%;
          display: block;
          object-fit: cover;
          object-position: center top;
          image-rendering: auto;
          transform: translateZ(0);
          backface-visibility: hidden;
        }
        .freedeck-native-library .freedeck-library-collection-card-mosaic-tile::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(6, 10, 14, 0.16));
          mix-blend-mode: normal;
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-collection-card-empty {
          position: absolute;
          inset: 0;
          display: grid;
          justify-items: center;
          align-content: center;
          gap: 10px;
          padding: 16px;
          font-size: 14px;
          line-height: 1.35;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: rgba(255, 246, 232, 0.82);
        }
        .freedeck-native-library .freedeck-library-collection-card-empty-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 6px;
          width: 100%;
          max-width: 96px;
        }
        .freedeck-native-library .freedeck-library-collection-card-empty-tile {
          aspect-ratio: 0.76;
          width: 100%;
          background:
            linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0.05)),
            linear-gradient(135deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03));
          box-shadow:
            inset 0 0 0 1px rgba(255,255,255,0.07),
            0 10px 16px rgba(0,0,0,0.14);
        }
        .freedeck-native-library .freedeck-library-collection-card-empty-label {
          font-size: 12px;
          line-height: 1.35;
          font-weight: 600;
          letter-spacing: 0.03em;
          color: rgba(239, 243, 247, 0.82);
        }
        .freedeck-native-library .freedeck-library-collection-card-scrim {
          position: absolute;
          inset: 0;
          background:
            linear-gradient(180deg, rgba(9, 12, 16, 0.1) 0%, rgba(9, 12, 16, 0.18) 24%, rgba(9, 12, 16, 0.44) 58%, rgba(9, 12, 16, 0.76) 100%),
            linear-gradient(145deg, rgba(255,255,255,0.08), transparent 28%);
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-collection-card-platform-badge {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0.96;
          filter: saturate(0.84) brightness(0.92) contrast(0.96) drop-shadow(0 12px 22px rgba(0, 0, 0, 0.34));
          pointer-events: none;
          mix-blend-mode: normal;
        }
        .freedeck-native-library .freedeck-library-collection-card-platform-image {
          width: 86%;
          height: 54%;
          object-fit: contain;
          object-position: center center;
          display: block;
        }
        .freedeck-native-library .freedeck-library-collection-card-platform-badge.is-fc-badge {
          filter: saturate(0.9) brightness(0.95) contrast(0.98) drop-shadow(0 14px 24px rgba(0, 0, 0, 0.32));
        }
        .freedeck-native-library .freedeck-library-collection-card-platform-image.is-fc-platform-image {
          width: 100%;
          height: 76%;
          transform: translateY(-2px);
        }
        .freedeck-native-library .freedeck-library-collection-card-content {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          padding: 14px 14px 16px;
          text-align: center;
          color: #fff7ee;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.38);
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-collection-card-title {
          font-size: 18px;
          line-height: 1.08;
          font-weight: 900;
          letter-spacing: 0.08em;
          margin-bottom: 4px;
        }
        .freedeck-native-library .freedeck-library-collection-card-count {
          font-size: 16px;
          line-height: 1;
          font-weight: 600;
          letter-spacing: 0.16em;
        }
        .freedeck-native-library .freedeck-library-platform-sections {
          display: flex;
          flex-direction: column;
          gap: 10px;
          width: 100%;
        }
        .freedeck-native-library .freedeck-library-platform-section {
          display: flex;
          flex-direction: column;
          gap: 8px;
          width: 100%;
        }
        .freedeck-native-library .freedeck-library-platform-section-title {
          width: 100%;
          max-width: 806px;
          margin: 0 auto;
          padding: 0 4px;
          box-sizing: border-box;
          font-size: 22px;
          line-height: 1.2;
          font-weight: 800;
          letter-spacing: 0.02em;
          color: #f4f8fc;
          text-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
        }
        .freedeck-native-library .freedeck-library-grid {
          display: grid;
          grid-template-columns: repeat(${LIBRARY_GRID_COLUMNS}, 133px);
          column-gap: 33px;
          row-gap: 37px;
          width: 100%;
          max-width: 100%;
          margin: 0;
          padding: 0 0 20px;
          align-items: start;
          justify-items: center;
          justify-content: center;
        }
        .freedeck-native-library .freedeck-library-grid-card {
          width: 133px;
          height: 200px;
          min-width: 0;
          align-self: start;
          isolation: isolate;
          display: block;
        }
        .freedeck-native-library .freedeck-library-grid-card > div {
          width: 133px !important;
          height: 200px !important;
          min-height: 200px !important;
          max-height: 200px !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        .freedeck-native-library .freedeck-library-grid-card::before {
          content: none;
        }
        .freedeck-native-library .freedeck-library-grid-card {
          position: relative;
        }
        .freedeck-native-library .freedeck-library-grid-card:has(.freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS}) {
          z-index: 16;
        }
        .freedeck-native-library .freedeck-library-grid-card-button {
          position: relative;
          z-index: 1;
          transform: scale(1);
          filter: saturate(0.98) brightness(1);
          transition: filter 180ms ease, z-index 0ms linear;
        }
        .freedeck-native-library .freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} {
          z-index: 8;
          filter: saturate(1.06) brightness(1.04);
        }
        .freedeck-native-library .freedeck-library-grid-card-frame {
          position: relative;
          width: 100%;
          height: 200px;
          overflow: visible;
          padding: 0;
        }
        .freedeck-native-library .freedeck-library-grid-card-installed-badge {
          position: absolute;
          top: 7px;
          right: 7px;
          z-index: 6;
          width: 20px;
          height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(56, 189, 120, 0.96);
          box-shadow:
            0 8px 16px rgba(0, 0, 0, 0.28),
            inset 0 0 0 1px rgba(255, 255, 255, 0.18);
          color: #f6fff9;
        }
        .freedeck-native-library .freedeck-library-grid-card-installed-badge-check {
          display: block;
          font-size: 12px;
          line-height: 1;
          font-weight: 900;
        }
        .freedeck-native-library .freedeck-library-grid-card-backdrop {
          position: absolute;
          inset: -10px -8px -28px;
          background-position: center;
          background-repeat: no-repeat;
          background-size: cover;
          filter: blur(48px) saturate(1.36) brightness(1.18);
          opacity: 0;
          transform: scale(0.94);
          transition: opacity 210ms ease, transform 210ms ease;
          pointer-events: none;
        }
        .freedeck-native-library .freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} .freedeck-library-grid-card-backdrop {
          opacity: 0.76;
          transform: scale(1.1);
        }
        .freedeck-native-library .freedeck-library-grid-card-cover-wrap {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: rgba(255,255,255,0.04);
          background-position: center;
          background-repeat: no-repeat;
          background-size: cover;
          box-shadow: 0 10px 18px rgba(0, 0, 0, 0.2), inset 0 0 0 1px rgba(255,255,255,0.04);
        }
        .freedeck-native-library .freedeck-library-grid-card-cover-wrap::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.015), rgba(0, 0, 0, 0.08));
          opacity: 0.28;
          pointer-events: none;
          z-index: 1;
        }
        .freedeck-native-library .freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} .freedeck-library-grid-card-cover-wrap {
          box-shadow: 0 14px 28px rgba(0, 0, 0, 0.3), inset 0 0 0 1px rgba(255,255,255,0.06);
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo {
          position: absolute;
          top: 50%;
          left: calc(100% + 6px);
          width: 176px;
          display: grid;
          gap: 6px;
          padding: 10px 12px;
          background: transparent;
          box-shadow: none;
          opacity: 0;
          pointer-events: none;
          transform: translate3d(-6px, -50%, 0);
          transition: opacity 150ms ease, transform 180ms ease;
          z-index: 9;
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo.is-sideinfo-left {
          left: auto;
          right: calc(100% + 6px);
          transform: translate3d(6px, -50%, 0);
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo-line {
          display: block;
          max-width: 100%;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo-line-primary {
          font-size: 14px;
          line-height: 1.3;
          font-weight: 700;
          color: #f4f8fb;
          letter-spacing: 0.01em;
          text-shadow:
            0 1px 1px rgba(0, 0, 0, 0.62),
            0 2px 6px rgba(0, 0, 0, 0.34),
            0 0 12px rgba(6, 12, 18, 0.22);
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo-line-secondary {
          font-size: 11px;
          line-height: 1.35;
          font-weight: 500;
          color: rgba(236, 242, 247, 0.92);
          text-shadow:
            0 1px 1px rgba(0, 0, 0, 0.56),
            0 2px 5px rgba(0, 0, 0, 0.28),
            0 0 10px rgba(6, 12, 18, 0.18);
        }
        .freedeck-native-library .freedeck-library-grid-card-sideinfo-line-meta {
          margin-top: 2px;
          font-size: 11px;
          line-height: 1.35;
          font-weight: 600;
          color: rgba(188, 223, 244, 0.96);
          text-shadow:
            0 1px 1px rgba(0, 0, 0, 0.58),
            0 2px 5px rgba(0, 0, 0, 0.3),
            0 0 10px rgba(6, 12, 18, 0.18);
        }
        .freedeck-native-library .freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} .freedeck-library-grid-card-sideinfo {
          opacity: 1;
          transform: translate3d(0, -50%, 0);
        }
        .freedeck-native-library .freedeck-library-load-more-card-frame {
          display: flex;
          align-items: stretch;
          justify-content: stretch;
        }
        .freedeck-native-library .freedeck-library-load-more-card-inner {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          gap: 10px;
          background: linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03));
          box-shadow: 0 10px 18px rgba(0, 0, 0, 0.2), inset 0 0 0 1px rgba(255,255,255,0.05);
        }
        .freedeck-native-library .freedeck-library-grid-card-button.${NATIVE_LIBRARY_CARD_FOCUS_STATE_CLASS} .freedeck-library-load-more-card-inner {
          box-shadow: 0 14px 28px rgba(0, 0, 0, 0.28), inset 0 0 0 1px rgba(255,255,255,0.08);
        }
        .freedeck-native-library .freedeck-library-load-more-card-title {
          font-size: 18px;
          line-height: 1.25;
          font-weight: 700;
          color: #eef4fa;
        }
        .freedeck-native-library .freedeck-library-load-more-card-subtitle {
          font-size: 11px;
          line-height: 1.45;
          color: rgba(236,241,246,0.68);
        }
        .freedeck-native-library .freedeck-library-grid-card-cover {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          backface-visibility: hidden;
          transform-origin: center center;
        }
        .freedeck-native-library .freedeck-library-empty {
          width: 100%;
          padding: 24px 16px;
          border-radius: 0;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.08);
          font-size: 12px;
          line-height: 1.45;
          opacity: 0.86;
          text-align: center;
        }
        .freedeck-native-library .freedeck-library-loading {
          width: 100%;
          box-sizing: border-box;
        }
        ${nativeLibraryTabCss}
      `}</style>
      <div className="freedeck-native-library-surface">
        <Tabs tabs={libraryTabs} activeTab={activeVisibleTab} onShowTab={onShowLibraryTab} autoFocusContents={false} />
        {activeVisibleTab === "resource_pool" ? (
          <div className="freedeck-resource-pool-fab-shell">
            <DialogButton
              className="freedeck-resource-pool-fab"
              onClick={() => {
                openResourcePoolSubmitModal();
              }}
              onOKButton={() => {
                openResourcePoolSubmitModal();
              }}
            >
              添加游戏
            </DialogButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function LibraryPage() {
  const [routeSignal, setRouteSignal] = useState<{ mode: LibraryRouteMode; requestKey: string }>(() =>
    getLibraryRouteSignalFromLocation(),
  );

  useEffect(() => {
    let lastRequestKey = routeSignal.requestKey;
    let lastMode = routeSignal.mode;
    const syncRouteSignal = () => {
      const nextSignal = getLibraryRouteSignalFromLocation();
      if (nextSignal.mode === lastMode && nextSignal.requestKey === lastRequestKey) return;
      lastMode = nextSignal.mode;
      lastRequestKey = nextSignal.requestKey;
      setRouteSignal(nextSignal);
    };

    window.addEventListener("hashchange", syncRouteSignal);
    window.addEventListener("popstate", syncRouteSignal);

    return () => {
      window.removeEventListener("hashchange", syncRouteSignal);
      window.removeEventListener("popstate", syncRouteSignal);
    };
  }, [routeSignal.mode, routeSignal.requestKey]);

  return <NativeLibraryPage routeMode={routeSignal.mode} routeRequestKey={routeSignal.requestKey} />;
}

function ShowcasePage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [focusedItemKey, setFocusedItemKey] = useState<string>("");
  const [showcase, setShowcase] = useState<PlayHistoryShowcaseData>(EMPTY_PLAY_HISTORY_SHOWCASE);
  const [coverMap, setCoverMap] = useState<Record<string, CatalogCoverData>>({});
  const [mediaMap, setMediaMap] = useState<Record<string, PlayHistoryShowcaseMediaData>>({});
  const [mediaLoadingKey, setMediaLoadingKey] = useState<string>("");
  const coverMapRef = useRef<Record<string, CatalogCoverData>>({});
  const coverPendingRef = useRef<Record<string, boolean>>({});
  const coverFailureUntilRef = useRef<Record<string, number>>({});
  const mediaPendingRef = useRef<Record<string, boolean>>({});

  const refreshShowcase = useCallback(async (silent = false) => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const result = await getTianyiPlayHistoryShowcase();
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取游玩展示数据失败");
      }
      const next = result.data || EMPTY_PLAY_HISTORY_SHOWCASE;
      setShowcase({
        total: Math.max(0, Number(next.total || 0)),
        played_total: Math.max(0, Number(next.played_total || 0)),
        active_total: Math.max(0, Number(next.active_total || 0)),
        total_playtime_seconds: Math.max(0, Number(next.total_playtime_seconds || 0)),
        total_playtime_text: String(next.total_playtime_text || ""),
        generated_at: Math.max(0, Number(next.generated_at || 0)),
        items: Array.isArray(next.items) ? next.items : [],
      });
    } catch (error) {
      if (!silent) toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [refreshing]);

  useEffect(() => {
    let alive = true;
    void refreshShowcase();
    const timer = window.setInterval(() => {
      if (!alive || document.hidden) return;
      void refreshShowcase(true);
    }, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [refreshShowcase]);

  const items = useMemo(
    () => (Array.isArray(showcase.items) ? showcase.items.filter((item) => Boolean(item && item.title)) : []),
    [showcase.items],
  );
  const playedItems = useMemo(() => items.filter((item) => hasPlayedMetrics(item)), [items]);
  const recentItems = useMemo(() => {
    const list = [...playedItems];
    list.sort((left, right) => {
      if (Boolean(left.playtime_active) !== Boolean(right.playtime_active)) return left.playtime_active ? -1 : 1;
      const lastPlayedDiff = compareNumbersDesc(left.playtime_last_played_at, right.playtime_last_played_at);
      if (lastPlayedDiff !== 0) return lastPlayedDiff;
      const playtimeDiff = compareNumbersDesc(left.playtime_seconds, right.playtime_seconds);
      if (playtimeDiff !== 0) return playtimeDiff;
      return String(left.title || "").localeCompare(String(right.title || ""), "zh-Hans-CN", { sensitivity: "base", numeric: true });
    });
    return list;
  }, [playedItems]);
  const rankedItems = useMemo(() => {
    const list = [...playedItems];
    list.sort((left, right) => {
      const playtimeDiff = compareNumbersDesc(left.playtime_seconds, right.playtime_seconds);
      if (playtimeDiff !== 0) return playtimeDiff;
      const sessionsDiff = compareNumbersDesc(left.playtime_sessions, right.playtime_sessions);
      if (sessionsDiff !== 0) return sessionsDiff;
      const lastPlayedDiff = compareNumbersDesc(left.playtime_last_played_at, right.playtime_last_played_at);
      if (lastPlayedDiff !== 0) return lastPlayedDiff;
      return String(left.title || "").localeCompare(String(right.title || ""), "zh-Hans-CN", { sensitivity: "base", numeric: true });
    });
    return list;
  }, [playedItems]);
  const activeItems = useMemo(() => recentItems.filter((item) => Boolean(item.playtime_active)), [recentItems]);
  const overviewFeaturedItem = useMemo(() => recentItems[0] || rankedItems[0] || items[0] || null, [items, rankedItems, recentItems]);
  const activeSourceItems = useMemo(() => {
    if (activeTab === "recent") return recentItems;
    if (activeTab === "ranked") return rankedItems;
    if (activeTab === "active") return activeItems;
    return overviewFeaturedItem ? [overviewFeaturedItem, ...recentItems, ...rankedItems] : [...recentItems, ...rankedItems];
  }, [activeItems, activeTab, overviewFeaturedItem, rankedItems, recentItems]);
  const featuredItem = useMemo(() => {
    const focused = activeSourceItems.find((item) => showcaseInstalledItemKey(item) === focusedItemKey);
    if (focused) return focused;
    if (activeTab === "recent") return recentItems[0] || null;
    if (activeTab === "ranked") return rankedItems[0] || null;
    if (activeTab === "active") return activeItems[0] || null;
    return overviewFeaturedItem;
  }, [activeItems, activeSourceItems, activeTab, focusedItemKey, overviewFeaturedItem, rankedItems, recentItems]);
  const featuredItemKey = useMemo(() => showcaseInstalledItemKey(featuredItem), [featuredItem]);
  const overviewPanelItem = useMemo(
    () => (activeTab === "overview" ? featuredItem : overviewFeaturedItem),
    [activeTab, featuredItem, overviewFeaturedItem],
  );
  const recentPanelItem = useMemo(
    () => (activeTab === "recent" ? featuredItem : recentItems[0] || null),
    [activeTab, featuredItem, recentItems],
  );
  const rankedPanelItem = useMemo(
    () => (activeTab === "ranked" ? featuredItem : rankedItems[0] || null),
    [activeTab, featuredItem, rankedItems],
  );
  const activePanelItem = useMemo(
    () => (activeTab === "active" ? featuredItem : activeItems[0] || null),
    [activeItems, activeTab, featuredItem],
  );

  useEffect(() => {
    if (!focusedItemKey) return;
    if (activeSourceItems.some((item) => showcaseInstalledItemKey(item) === focusedItemKey)) return;
    setFocusedItemKey("");
  }, [activeSourceItems, focusedItemKey]);

  const ensureCover = useCallback(async (item: InstalledGameItem | null | undefined) => {
    if (!item) return;
    const pseudoItem = showcaseCatalogLikeItem(item);
    const cacheKey = catalogCoverCacheKey(pseudoItem);
    if (!cacheKey) return;
    if (coverPendingRef.current[cacheKey]) return;
    if (coverMapRef.current[cacheKey]) return;
    if (isCatalogCoverResolveCoolingDown(coverFailureUntilRef.current, cacheKey)) return;

    coverPendingRef.current[cacheKey] = true;
    try {
      const result = await resolveTianyiCatalogCover({
        game_id: String(item.game_id || ""),
        title: String(item.title || ""),
        categories: "",
      });
      const nextData = result.data || {
        cover_url: "",
        square_cover_url: "",
        source: "",
        matched_title: "",
        app_id: Number(item.steam_app_id || 0),
        protondb_tier: "",
      };
      const resolvedCover: CatalogCoverData = {
        cover_url: String(nextData.cover_url || ""),
        square_cover_url: String(nextData.square_cover_url || ""),
        source: String(nextData.source || ""),
        matched_title: String(nextData.matched_title || ""),
        app_id: Number(nextData.app_id || item.steam_app_id || 0),
        protondb_tier: String(nextData.protondb_tier || ""),
        cached: Boolean(nextData.cached),
      };
      coverMapRef.current = { ...coverMapRef.current, [cacheKey]: resolvedCover };
      delete coverFailureUntilRef.current[cacheKey];
      warmLibraryCoverCandidates(buildPreferredCoverCandidates(pseudoItem, resolvedCover), 2);
      setCoverMap((prev) => ({ ...prev, [cacheKey]: resolvedCover }));
    } catch {
      coverFailureUntilRef.current[cacheKey] = Date.now() + CATALOG_COVER_FAILURE_COOLDOWN_MS;
    } finally {
      delete coverPendingRef.current[cacheKey];
    }
  }, []);

  useEffect(() => {
    const sourceItems =
      activeTab === "recent"
        ? recentItems.slice(0, 10)
        : activeTab === "ranked"
          ? rankedItems.slice(0, 10)
          : activeTab === "active"
            ? activeItems.slice(0, 10)
            : [...recentItems.slice(0, 6), ...rankedItems.slice(0, 6)];
    const seen = new Set<string>();
    for (const item of sourceItems) {
      const cacheKey = catalogCoverCacheKey(showcaseCatalogLikeItem(item));
      if (!cacheKey || seen.has(cacheKey)) continue;
      seen.add(cacheKey);
      void ensureCover(item);
    }
  }, [activeItems, activeTab, ensureCover, rankedItems, recentItems]);

  useEffect(() => {
    if (!featuredItem) return;
    const cacheKey = catalogCoverCacheKey(showcaseCatalogLikeItem(featuredItem));
    if (!cacheKey) return;
    if (mediaPendingRef.current[cacheKey] || mediaMap[cacheKey]) return;

    mediaPendingRef.current[cacheKey] = true;
    setMediaLoadingKey(cacheKey);
    void ensureCover(featuredItem);
    void (async () => {
      try {
        const result = await getTianyiPlayHistoryShowcaseMedia({
          game_id: String(featuredItem.game_id || ""),
          title: String(featuredItem.title || ""),
          steam_app_id: Number(featuredItem.steam_app_id || 0),
        });
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "读取展示媒体失败");
        }
        const mediaData = result.data;
        setMediaMap((prev) => ({
          ...prev,
          [cacheKey]: {
            ...EMPTY_PLAY_HISTORY_SHOWCASE_MEDIA,
            ...mediaData,
            screenshots: Array.isArray(mediaData.screenshots) ? mediaData.screenshots : [],
          },
        }));
      } catch {
        setMediaMap((prev) => ({ ...prev, [cacheKey]: { ...EMPTY_PLAY_HISTORY_SHOWCASE_MEDIA } }));
      } finally {
        delete mediaPendingRef.current[cacheKey];
        setMediaLoadingKey((current) => (current === cacheKey ? "" : current));
      }
    })();
  }, [ensureCover, featuredItem, mediaMap]);

  const renderFeaturedPanel = useCallback(
    (sectionTitle: string, item: InstalledGameItem | null | undefined, emptyText: string) => {
      if (!item) {
        return (
          <PanelSection title={sectionTitle}>
            <PanelSectionRow>{emptyText}</PanelSectionRow>
          </PanelSection>
        );
      }

      const pseudoItem = showcaseCatalogLikeItem(item);
      const cacheKey = catalogCoverCacheKey(pseudoItem);
      const cover = coverMap[cacheKey] || null;
      const media = mediaMap[cacheKey] || EMPTY_PLAY_HISTORY_SHOWCASE_MEDIA;
      const portrait = buildShowcaseRowCover(item, cover);
      const itemKey = showcaseInstalledItemKey(item);
      const hero =
        String(media.hero_url || "").trim() ||
        String(cover?.cover_url || "").trim() ||
        String(cover?.square_cover_url || "").trim() ||
        buildLibraryPlaceholderCover({ ...pseudoItem, categories: "Freedeck" }, "library", "hero");
      const screenshots = (Array.isArray(media.screenshots) ? media.screenshots : [])
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .slice(0, 4);
      const cloudSaveLastUploaded = formatLastPlayedText(item.cloud_save_last_uploaded_at);
      const cloudSaveRelative = formatRelativeElapsedText(item.cloud_save_last_uploaded_at);

      return (
        <PanelSection title={sectionTitle}>
          <PanelSectionRow>
            <Focusable
              style={{ width: "100%", display: "block", borderRadius: "16px" }}
              onFocus={() => setFocusedItemKey(itemKey)}
              onClick={() => setFocusedItemKey(itemKey)}
              onOKButton={() => setFocusedItemKey(itemKey)}
              onOKActionDescription="预览"
            >
              <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div
                  style={{
                    width: "100%",
                    minHeight: "168px",
                    borderRadius: "14px",
                    overflow: "hidden",
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  <img
                    src={hero}
                    alt={String(item.title || "展示头图")}
                    style={{ display: "block", width: "100%", height: "168px", objectFit: "cover" }}
                  />
                </div>
                <div style={{ display: "flex", gap: "12px", alignItems: "stretch", width: "100%" }}>
                  <div
                    style={{
                      width: "88px",
                      minWidth: "88px",
                      borderRadius: "12px",
                      overflow: "hidden",
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      alignSelf: "flex-start",
                    }}
                  >
                    <img
                      src={portrait}
                      alt={String(item.title || "封面")}
                      style={{ display: "block", width: "88px", height: "132px", objectFit: "cover" }}
                    />
                  </div>
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ fontSize: "18px", fontWeight: 700, lineHeight: 1.35 }}>{item.title || "未命名游戏"}</div>
                    <div style={{ fontSize: "12px", opacity: 0.92 }}>
                      {`游玩时长：${formatPlaytimeText(item.playtime_seconds || 0, item.playtime_text)} ｜ 游玩次数：${Math.max(
                        0,
                        Number(item.playtime_sessions || 0),
                      )}`}
                    </div>
                    <div style={{ fontSize: "12px", opacity: 0.72 }}>
                      {`最近游玩：${formatLastPlayedText(item.playtime_last_played_at)}${item.status ? ` ｜ ${formatInstalledStatusText(item.status)}` : ""}`}
                    </div>
                    <div style={{ fontSize: "12px", opacity: 0.72 }}>
                      {`云存档同步：${cloudSaveLastUploaded} ｜ ${cloudSaveRelative}`}
                    </div>
                    {mediaLoadingKey === cacheKey && (
                      <div style={{ fontSize: "12px", opacity: 0.66 }}>正在加载截图和头图...</div>
                    )}
                  </div>
                </div>
                {screenshots.length > 0 && (
                  <div style={{ width: "100%", display: "flex", gap: "8px", overflowX: "auto" }}>
                    {screenshots.map((url, index) => (
                      <div
                        key={`${cacheKey}_shot_${index}`}
                        style={{
                          width: "148px",
                          minWidth: "148px",
                          height: "84px",
                          borderRadius: "10px",
                          overflow: "hidden",
                          background: "rgba(255,255,255,0.05)",
                          border: "1px solid rgba(255,255,255,0.08)",
                        }}
                      >
                        <img
                          src={url}
                          alt={`${String(item.title || "游戏")} 截图 ${index + 1}`}
                          style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Focusable>
          </PanelSectionRow>
        </PanelSection>
      );
    },
    [coverMap, mediaLoadingKey, mediaMap],
  );

  const renderGameRows = useCallback(
    (sourceItems: InstalledGameItem[], emptyText: string) => {
      if (!sourceItems.length) {
        return <PanelSectionRow>{emptyText}</PanelSectionRow>;
      }
      return sourceItems.map((item, index) => {
        const title = String(item.title || "未命名游戏");
        const itemKey = showcaseInstalledItemKey(item);
        const isPreviewed = itemKey === featuredItemKey;
        const metaSegments = [
          `游玩时长：${formatPlaytimeText(item.playtime_seconds || 0, item.playtime_text)}`,
          `游玩次数：${Math.max(0, Number(item.playtime_sessions || 0))}`,
        ];
        const detailSegments = [formatLastPlayedText(item.playtime_last_played_at)];
        detailSegments.push(`云存档 ${formatLastPlayedText(item.cloud_save_last_uploaded_at)}`);
        if (item.size_text) detailSegments.push(String(item.size_text));
        if (item.status) detailSegments.push(formatInstalledStatusText(item.status));
        const cover = coverMap[catalogCoverCacheKey(showcaseCatalogLikeItem(item))] || null;
        const coverUrl = buildShowcaseRowCover(item, cover);

        return (
          <PanelSectionRow key={`${item.game_id || title}_${index}`}>
            <Focusable
              style={{
                width: "100%",
                display: "block",
                borderRadius: "14px",
              }}
              onFocus={() => setFocusedItemKey(itemKey)}
              onClick={() => setFocusedItemKey(itemKey)}
              onOKButton={() => setFocusedItemKey(itemKey)}
              onOKActionDescription="预览"
            >
              <div
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "10px 12px",
                  boxSizing: "border-box",
                  borderRadius: "14px",
                  background: isPreviewed ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.04)",
                  border: isPreviewed ? "1px solid rgba(255,255,255,0.2)" : "1px solid rgba(255,255,255,0.08)",
                }}
              >
                  <div
                    style={{
                      width: "56px",
                      minWidth: "56px",
                      height: "80px",
                      borderRadius: "10px",
                      overflow: "hidden",
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      flex: "0 0 auto",
                    }}
                  >
                    <img
                      src={coverUrl}
                      alt={title}
                      style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "14px",
                          fontWeight: 600,
                          lineHeight: 1.35,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          flex: 1,
                        }}
                        title={title}
                      >
                        {title}
                      </div>
                      {item.playtime_active && (
                        <div
                          style={{
                            fontSize: "11px",
                            borderRadius: "999px",
                            padding: "2px 8px",
                            background: "rgba(67, 181, 129, 0.18)",
                            color: "#b8f3d7",
                            flex: "0 0 auto",
                          }}
                        >
                          进行中
                        </div>
                      )}
                      {cover?.source && (
                        <div style={{ fontSize: "10px", opacity: 0.5, flex: "0 0 auto" }}>{String(cover.source || "")}</div>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", opacity: 0.92 }}>{metaSegments.join(" ｜ ")}</div>
                    <div style={{ fontSize: "12px", opacity: 0.72 }}>{`最近游玩：${detailSegments.join(" ｜ ")}`}</div>
                  </div>
                </div>
            </Focusable>
          </PanelSectionRow>
        );
      });
    },
    [coverMap, featuredItemKey],
  );

  const overviewContent = useMemo(
    () => (
      <>
        <PanelSection title="概览">
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={() => void refreshShowcase()} disabled={refreshing}>
              {refreshing ? "刷新中..." : "刷新展示数据"}
            </ButtonItem>
          </PanelSectionRow>
          <PanelSectionRow>
            <div style={{ width: "100%", display: "flex", flexWrap: "wrap", gap: "10px" }}>
              {[
                { label: "已安装", value: String(showcase.total || 0) },
                { label: "已游玩", value: String(showcase.played_total || 0) },
                { label: "进行中", value: String(showcase.active_total || 0) },
                {
                  label: "累计时长",
                  value: String(showcase.total_playtime_text || formatPlaytimeText(showcase.total_playtime_seconds || 0)),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    minWidth: "140px",
                    flex: "1 1 0",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "rgba(255,255,255,0.06)",
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ fontSize: "12px", opacity: 0.72 }}>{item.label}</div>
                  <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "4px" }}>{item.value}</div>
                </div>
              ))}
            </div>
          </PanelSectionRow>
          <PanelSectionRow>
            <div style={{ fontSize: "12px", opacity: 0.72 }}>
              {`数据更新时间：${formatLastPlayedText(showcase.generated_at)}`}
            </div>
          </PanelSectionRow>
        </PanelSection>
        {renderFeaturedPanel("本期焦点", overviewPanelItem, "还没有可展示的焦点游戏")}
        <PanelSection title="最近游玩（Top 5）">{renderGameRows(recentItems.slice(0, 5), "还没有游玩记录")}</PanelSection>
        <PanelSection title="时长排行（Top 5）">{renderGameRows(rankedItems.slice(0, 5), "还没有可排行的游玩记录")}</PanelSection>
      </>
    ),
    [overviewPanelItem, rankedItems, recentItems, refreshing, renderFeaturedPanel, renderGameRows, showcase.active_total, showcase.generated_at, showcase.played_total, showcase.total, showcase.total_playtime_seconds, showcase.total_playtime_text, refreshShowcase],
  );

  const recentContent = useMemo(
    () => (
      <>
        {renderFeaturedPanel("最近游玩焦点", recentPanelItem, "还没有游玩记录")}
        <PanelSection title={`最近游玩（${recentItems.length}）`}>{renderGameRows(recentItems, "还没有游玩记录")}</PanelSection>
      </>
    ),
    [recentItems, recentPanelItem, renderFeaturedPanel, renderGameRows],
  );
  const rankedContent = useMemo(
    () => (
      <>
        {renderFeaturedPanel("时长排行焦点", rankedPanelItem, "还没有可排行的游玩记录")}
        <PanelSection title={`时长排行（${rankedItems.length}）`}>{renderGameRows(rankedItems, "还没有可排行的游玩记录")}</PanelSection>
      </>
    ),
    [rankedItems, rankedPanelItem, renderFeaturedPanel, renderGameRows],
  );
  const activeContent = useMemo(
    () => (
      <>
        {renderFeaturedPanel("当前焦点", activePanelItem, "当前没有正在游玩的游戏")}
        <PanelSection title={`正在游玩（${activeItems.length}）`}>{renderGameRows(activeItems, "当前没有正在游玩的游戏")}</PanelSection>
      </>
    ),
    [activeItems, activePanelItem, renderFeaturedPanel, renderGameRows],
  );

  const tabs = useMemo(
    () => [
      { id: "overview", title: "概览", content: overviewContent },
      { id: "recent", title: "最近游玩", content: recentContent },
      { id: "ranked", title: "时长排行", content: rankedContent },
      { id: "active", title: "正在游玩", content: activeContent },
    ],
    [activeContent, overviewContent, rankedContent, recentContent],
  );

  if (loading) {
    return (
      <PanelSection title="游玩展示">
        <PanelSectionRow>
          <FreedeckLoadingIndicator text="加载中..." size={60} minHeight={120} padding="8px 0" />
        </PanelSectionRow>
      </PanelSection>
    );
  }

  return (
    <div
      className="freedeck-showcase-root"
      style={{
        paddingTop: 48,
        paddingBottom: 24,
        minHeight: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
      }}
    >
      <Tabs tabs={tabs} activeTab={activeTab} onShowTab={setActiveTab} autoFocusContents={true} />
    </div>
  );
}

function SettingsPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [checkingMediaMounts, setCheckingMediaMounts] = useState<boolean>(false);
  const [clearingLogin, setClearingLogin] = useState<boolean>(false);
  const [savingQuarkCookie, setSavingQuarkCookie] = useState<boolean>(false);
  const [clearingQuarkLogin, setClearingQuarkLogin] = useState<boolean>(false);
  const [clearingBaiduLogin, setClearingBaiduLogin] = useState<boolean>(false);
  const [exchangingBaiduOpenapiCode, setExchangingBaiduOpenapiCode] = useState<boolean>(false);
  const [clearingBaiduOpenapiLogin, setClearingBaiduOpenapiLogin] = useState<boolean>(false);
  const [startingBaiduOpenapiSpeedTest, setStartingBaiduOpenapiSpeedTest] = useState<boolean>(false);
  const [benchmarkingBaiduAlistSpeedTest, setBenchmarkingBaiduAlistSpeedTest] = useState<boolean>(false);
  const [startingBaiduAlistSpeedTest, setStartingBaiduAlistSpeedTest] = useState<boolean>(false);
  const [benchmarkingAlistBackend, setBenchmarkingAlistBackend] = useState<boolean>(false);
  const [startingAlistBackendDownload, setStartingAlistBackendDownload] = useState<boolean>(false);
  const [comparingBaiduDownloadChannels, setComparingBaiduDownloadChannels] = useState<boolean>(false);
  const [savingCtfileToken, setSavingCtfileToken] = useState<boolean>(false);
  const [clearingCtfileToken, setClearingCtfileToken] = useState<boolean>(false);
  const [startingBaiduCapture, setStartingBaiduCapture] = useState<boolean>(false);
  const [downloadingSwitchEmulator, setDownloadingSwitchEmulator] = useState<boolean>(false);
  const [downloadingPs1Emulator, setDownloadingPs1Emulator] = useState<boolean>(false);
  const [downloadingPs2Emulator, setDownloadingPs2Emulator] = useState<boolean>(false);
  const [downloadingPs3Emulator, setDownloadingPs3Emulator] = useState<boolean>(false);
  const [downloadingPspEmulator, setDownloadingPspEmulator] = useState<boolean>(false);
  const [downloadingFcEmulator, setDownloadingFcEmulator] = useState<boolean>(false);
  const [downloadingMdEmulator, setDownloadingMdEmulator] = useState<boolean>(false);
  const [downloadingGbaEmulator, setDownloadingGbaEmulator] = useState<boolean>(false);
  const [downloading3dsEmulator, setDownloading3dsEmulator] = useState<boolean>(false);
  const [downloadingNdsEmulator, setDownloadingNdsEmulator] = useState<boolean>(false);
  const [downloadingArcadeEmulator, setDownloadingArcadeEmulator] = useState<boolean>(false);
  const [uninstallingEmulatorId, setUninstallingEmulatorId] = useState<string>("");
  const [switchEmulatorStatus, setSwitchEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps1EmulatorStatus, setPs1EmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps2EmulatorStatus, setPs2EmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ps3EmulatorStatus, setPs3EmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [pspEmulatorStatus, setPspEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [fcEmulatorStatus, setFcEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [mdEmulatorStatus, setMdEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [gbaEmulatorStatus, setGbaEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [threedsEmulatorStatus, setThreedsEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [ndsEmulatorStatus, setNdsEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [arcadeEmulatorStatus, setArcadeEmulatorStatus] =
    useState<SwitchEmulatorStatusData & { loaded: boolean }>(EMPTY_SWITCH_EMULATOR_STATUS);
  const [activeTab, setActiveTab] = useState<string>("paths");
  const [settings, setSettings] = useState<SettingsState>(EMPTY_SETTINGS);
  const [login, setLogin] = useState<LoginState>(EMPTY_STATE.login);
  const [quarkLogin, setQuarkLogin] = useState<LoginState>(EMPTY_STATE.quark_login);
  const [qqdocsLogin, setQqdocsLogin] = useState<QqdocsLoginState>(EMPTY_STATE.login);
  const [baiduLogin, setBaiduLogin] = useState<LoginState>(EMPTY_STATE.baidu_login);
  const [baiduOpenapiLogin, setBaiduOpenapiLogin] = useState<BaiduOpenApiLoginState>(EMPTY_STATE.baidu_openapi_login);
  const [baiduAlistAuthLogin, setBaiduAlistAuthLogin] = useState<BaiduAlistAuthLoginState>(EMPTY_STATE.baidu_alist_auth_login);
  const [ctfileLogin, setCtfileLogin] = useState<CtfileLoginState>(EMPTY_STATE.ctfile_login);
  const [quarkCookieDraft, setQuarkCookieDraft] = useState<string>("");
  const [ctfileTokenDraft, setCtfileTokenDraft] = useState<string>("");
  const [alistBaseUrlDraft, setAlistBaseUrlDraft] = useState<string>("");
  const [alistTokenDraft, setAlistTokenDraft] = useState<string>("");
  const [alistRemotePathDraft, setAlistRemotePathDraft] = useState<string>("");
  const [baiduLoginCapture, setBaiduLoginCapture] = useState<Record<string, unknown>>({});
  const [settingsProxyBaseUrl, setSettingsProxyBaseUrl] = useState<string>("");
  const [emulatorManagerCoverMap, setEmulatorManagerCoverMap] = useState<Record<string, CatalogCoverData>>({});
  const [catalogDate, setCatalogDate] = useState<string>("2026-02-23");
  const [catalogCsvPath, setCatalogCsvPath] = useState<string>("");
  const [updatingCatalog, setUpdatingCatalog] = useState<boolean>(false);
  const [pluginReleaseState, setPluginReleaseState] = useState<PluginReleaseDownloadState>(EMPTY_PLUGIN_RELEASE_STATE);
  const [checkingPluginRelease, setCheckingPluginRelease] = useState<boolean>(false);
  const [cloudSaveUploadState, setCloudSaveUploadState] = useState<CloudSaveUploadState>(EMPTY_CLOUD_SAVE_STATE);
  const [startingCloudSaveUpload, setStartingCloudSaveUpload] = useState<boolean>(false);
  const [runtimeRepairState, setRuntimeRepairState] = useState<RuntimeRepairState>(EMPTY_RUNTIME_REPAIR_STATE);
  const [loadingRuntimeRepairWizard, setLoadingRuntimeRepairWizard] = useState<boolean>(false);
  const [startingRuntimeRepair, setStartingRuntimeRepair] = useState<boolean>(false);
  const [reimportingMissingSteamGames, setReimportingMissingSteamGames] = useState<boolean>(false);
  const [checkingQqdocsLogin, setCheckingQqdocsLogin] = useState<boolean>(false);
  const [splitDraft, setSplitDraft] = useState<number>(16);
  const settingsContainerRef = useRef<HTMLDivElement | null>(null);
  const settingsActionButtonRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const settingsActionTargetRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const emulatorManagerCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const emulatorManagerActionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const emulatorManagerCoverMapRef = useRef<Record<string, CatalogCoverData>>({});
  const emulatorManagerCoverPendingRef = useRef<Record<string, boolean>>({});
  const emulatorManagerCoverFailureUntilRef = useRef<Record<string, number>>({});
  const emulatorManagerCoverQueueRef = useRef<EmulatorManagerData[]>([]);
  const emulatorManagerCoverQueuedRef = useRef<Record<string, boolean>>({});
  const emulatorManagerCoverActiveCountRef = useRef<number>(0);
  const settingsMountedRef = useRef<boolean>(true);
  const qqdocsLoginPollTokenRef = useRef<number>(0);
  const pluginReleaseStateSignatureRef = useRef<string>("");
  const pluginReleaseStateRef = useRef<PluginReleaseDownloadState>(EMPTY_PLUGIN_RELEASE_STATE);
  const cloudSaveUploadStateSignatureRef = useRef<string>("");
  const runtimeRepairStateSignatureRef = useRef<string>("");
  const baiduOpenapiDrafts = useSyncExternalStore(subscribeBaiduOpenapiDraftStore, getBaiduOpenapiDraftStoreSnapshot);
  const baiduOpenapiAuthCodeDraft = baiduOpenapiDrafts.authCode;
  const setBaiduOpenapiAuthCodeDraft = useCallback((next: string) => {
    updateBaiduOpenapiDraftStore({ authCode: next });
  }, []);
  const setSettingsActionButtonRef = useCallback(
    (key: string) => (node: HTMLDivElement | null) => {
      settingsActionButtonRefs.current[key] = node;
    },
    [],
  );
  const setSettingsActionTargetRef = useCallback(
    (key: string) => (node: HTMLDivElement | null) => {
      settingsActionTargetRefs.current[key] = node;
    },
    [],
  );
  const setEmulatorManagerCardRef = useCallback(
    (emulatorId: string) => (node: HTMLDivElement | null) => {
      emulatorManagerCardRefs.current[emulatorId] = node;
    },
    [],
  );
  const setEmulatorManagerActionRef = useCallback(
    (emulatorId: string, actionIndex: number) => (node: HTMLDivElement | null) => {
      emulatorManagerActionRefs.current[`${emulatorId}:${actionIndex}`] = node;
    },
    [],
  );
  const settingsActionRows = useMemo(
    () => [
      { id: "download-dir", keys: ["download-dir-pick", "download-dir-media"] },
      { id: "install-dir", keys: ["install-dir-pick", "install-dir-media"] },
      { id: "cloud-save", keys: ["cloud-save-upload", "cloud-save-restore"] },
      { id: "cloud-save-backup", keys: ["cloud-save-backup-local"] },
      { id: "cloud-save-import", keys: ["cloud-save-import-local"] },
    ],
    [],
  );
  const settingsActionVerticalMap = useMemo(
    () =>
      ({
        "download-dir": { up: "", down: "install-dir" },
        "install-dir": { up: "download-dir", down: "target:auto-delete-package" },
        "cloud-save": { up: "", down: "cloud-save-backup" },
        "cloud-save-backup": { up: "cloud-save", down: "cloud-save-import" },
        "cloud-save-import": { up: "cloud-save-backup", down: "target:cloud-save-auto-upload" },
      }) as Record<string, { up: string; down: string }>,
    [],
  );
  const onSettingsActionRowDirection = useCallback(
    (rowId: string, index: number, button: number) => {
      const rowIndex = settingsActionRows.findIndex((row) => row.id === rowId);
      if (rowIndex < 0) return false;
      const row = settingsActionRows[rowIndex];
      const rowRefs = row.keys.map((key) => settingsActionButtonRefs.current[key] || null);
      if (button === GamepadButton.DIR_LEFT || button === GamepadButton.DIR_RIGHT) {
        return handleHorizontalGamepadRowNavigation(button, rowRefs, index, false);
      }
      if (button !== GamepadButton.DIR_UP && button !== GamepadButton.DIR_DOWN) return false;

      const vertical = settingsActionVerticalMap[rowId] || { up: "", down: "" };
      const targetId = button === GamepadButton.DIR_UP ? vertical.up : vertical.down;
      if (!targetId) return false;

      const target = targetId.startsWith("target:")
        ? (settingsActionTargetRefs.current[targetId.slice("target:".length)] || null)
        : (() => {
            const nextRow = settingsActionRows.find((item) => item.id === targetId);
            if (!nextRow || !nextRow.keys.length) return null;
            const nextKey = nextRow.keys[Math.min(index, Math.max(0, nextRow.keys.length - 1))] || nextRow.keys[0];
            return settingsActionButtonRefs.current[nextKey] || null;
          })();
      if (!target) return false;
      focusNavigableElement(target);
      return true;
    },
    [settingsActionRows, settingsActionVerticalMap],
  );
  const tabStabilityCss = useMemo(
    () => `
      .freedeck-settings-root [class*="TabContentsScroll"],
      .freedeck-settings-root [class*="TabContents"],
      .freedeck-settings-root [class*="TabContent"],
      .freedeck-settings-root [class*="ScrollPanel"] {
        scrollbar-gutter: stable both-edges !important;
        overflow-y: auto !important;
      }
      .freedeck-settings-root [class*="TabHeaderRowWrapper"],
      .freedeck-settings-root [class*="TabRowTabs"],
      .freedeck-settings-root [class*="TabsRowScroll"],
      .freedeck-settings-root [class*="TabRow"],
      .freedeck-settings-root [class*="TabRowSpacer"],
      .freedeck-settings-root [class*="Left"],
      .freedeck-settings-root [class*="Right"],
      .freedeck-settings-root [class*="Glyphs"],
      .freedeck-settings-root [class*="Arrows"] {
        transition: none !important;
        animation: none !important;
        scroll-behavior: auto !important;
        transform: none !important;
      }
      .freedeck-settings-root [role="tablist"] {
        scroll-behavior: auto !important;
      }
    `,
    [],
  );

  const openSettingsTextFieldModal = useCallback(
    (options: {
      title: string;
      description?: string;
      value: string;
      password?: boolean;
      okText?: string;
      cancelText?: string;
      onChange: (value: string) => void;
      onSubmit?: (value: string) => Promise<void> | void;
    }) => {
      const Modal = (props: { closeModal?: () => void }) => {
        const [value, setValue] = useState<string>(String(options.value || ""));
        const [submitting, setSubmitting] = useState<boolean>(false);
        const valueRef = useRef<string>(String(options.value || ""));
        const fieldHostRef = useRef<HTMLDivElement | null>(null);
        const closeTimerRef = useRef<number | null>(null);
        const title = String(options.title || "").trim() || "输入";
        const description = String(options.description || "").trim();
        const okText = String(options.okText || "").trim() || "完成";
        const cancelText = String(options.cancelText || "").trim() || "关闭";

        const syncValue = useCallback(
          (eventOrValue: unknown) => {
            const normalized = getTextFieldValue(eventOrValue);
            valueRef.current = normalized;
            setValue(normalized);
            options.onChange(normalized);
          },
          [options],
        );

        const commitCurrentValue = useCallback((): string => {
          try {
            const input = fieldHostRef.current?.querySelector("input, textarea") as HTMLInputElement | HTMLTextAreaElement | null;
            const normalized = String(input?.value ?? valueRef.current ?? "");
            valueRef.current = normalized;
            setValue(normalized);
            options.onChange(normalized);
            return normalized;
          } catch {
            const fallback = String(valueRef.current || "");
            options.onChange(fallback);
            return fallback;
          }
        }, [options]);

        const requestClose = useCallback(() => {
          if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
          }
          closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            props.closeModal?.();
          }, 140);
        }, [props]);

        const handleConfirm = useCallback(async () => {
          const normalized = commitCurrentValue();
          if (!options.onSubmit) {
            requestClose();
            return;
          }
          if (submitting) return;
          setSubmitting(true);
          try {
            await options.onSubmit(normalized);
            requestClose();
          } catch (error) {
            toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
          } finally {
            setSubmitting(false);
          }
        }, [commitCurrentValue, options, requestClose, submitting]);

        useEffect(() => {
          const timers = [60, 180, 360, 720].map((delay) => window.setTimeout(() => showSteamDeckKeyboard(), delay));
          return () => {
            for (const timer of timers) {
              window.clearTimeout(timer);
            }
            if (closeTimerRef.current !== null) {
              window.clearTimeout(closeTimerRef.current);
              closeTimerRef.current = null;
            }
            hideSteamDeckKeyboard();
          };
        }, []);

        return (
          <ConfirmModal
            strTitle={title}
            strOKButtonText={submitting ? "处理中..." : okText}
            strCancelButtonText={cancelText}
            onOK={() => {
              void handleConfirm();
            }}
            onCancel={() => {
              if (submitting) return;
              commitCurrentValue();
              requestClose();
            }}
          >
            <div ref={fieldHostRef}>
              <TextField
                value={value}
                label={title}
                description={description || undefined}
                bShowClearAction={true}
                bIsPassword={Boolean(options.password)}
                focusOnMount={true}
                onChange={syncValue}
                onFocus={() => showSteamDeckKeyboard()}
              />
            </div>
          </ConfirmModal>
        );
      };

      showModal(<Modal />, undefined, { strTitle: "Freedeck", bNeverPopOut: true });
    },
    [toaster],
  );

  const openSettingsMessageModal = useCallback((title: string, message: string) => {
    const normalizedTitle = String(title || "").trim() || "Freedeck";
    const normalizedMessage = String(message || "").trim() || "未知错误";
    const Modal = (props: { closeModal?: () => void }) => (
      <ConfirmModal
        strTitle={normalizedTitle}
        strOKButtonText="知道了"
        strCancelButtonText="关闭"
        onOK={() => props.closeModal?.()}
        onCancel={() => props.closeModal?.()}
      >
        <div
          style={{
            fontSize: "12px",
            lineHeight: 1.55,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            maxHeight: "52vh",
            overflowY: "auto",
          }}
        >
          {normalizedMessage}
        </div>
      </ConfirmModal>
    );
    showModal(<Modal />, undefined, { strTitle: normalizedTitle, bNeverPopOut: true });
  }, []);

  useEffect(() => {
    const classMap = getGamepadTabClassMap();
    if (!classMap) return;
    const styleId = "freedeck-settings-tabs-no-jitter";
    if (document.getElementById(styleId)) return;
    const style = document.createElement("style");
    style.id = styleId;
    const scope = ".freedeck-settings-root";
    const rules: string[] = [];
    if (classMap.TabsRowScroll) {
      rules.push(`${scope} .${classMap.TabsRowScroll}{scroll-behavior:auto !important;}`);
    }
    if (classMap.TabRowTabs) {
      rules.push(`${scope} .${classMap.TabRowTabs}{transition:none !important;}`);
      rules.push(`${scope} .${classMap.TabRowTabs}{scroll-snap-type:none !important;}`);
    }
    if (classMap.Tab) {
      rules.push(`${scope} .${classMap.Tab}{transition:none !important;}`);
    }
    style.textContent = rules.join("\n");
    document.head.appendChild(style);
  }, []);

  useEffect(() => {
    settingsMountedRef.current = true;
    return () => {
      settingsMountedRef.current = false;
      qqdocsLoginPollTokenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const handle = window.requestAnimationFrame(() => {
      resetDeckyTabRowScroll(settingsContainerRef.current);
    });
    return () => window.cancelAnimationFrame(handle);
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;

    const adoptBaseUrl = (rawUrl: string) => {
      const candidate = String(rawUrl || "").trim();
      if (!candidate) return;
      try {
        const parsed = new URL(candidate);
        if (!cancelled) {
          setSettingsProxyBaseUrl(parsed.origin.replace(/\/+$/, ""));
        }
      } catch {
        // ignore
      }
    };

    adoptBaseUrl(LOCAL_API_ORIGIN_FALLBACK);
    void (async () => {
      try {
        const result = await getTianyiLibraryUrl();
        if (result.status !== "success") return;
        adoptBaseUrl(String(result.url || result.data?.url || ""));
      } catch {
        // keep fallback
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    emulatorManagerCoverMapRef.current = emulatorManagerCoverMap;
  }, [emulatorManagerCoverMap]);

  const ensureEmulatorManagerCover = useCallback(async (emulator: EmulatorManagerData | null | undefined) => {
    if (!emulator) return;
    const pseudoItem = buildEmulatorManagerCatalogPseudoItem(emulator);
    const cacheKey = catalogCoverCacheKey(pseudoItem);
    if (!cacheKey) return;
    if (emulatorManagerCoverPendingRef.current[cacheKey]) return;

    const existing = emulatorManagerCoverMapRef.current[cacheKey];
    if (existing && hasPositiveCatalogCoverData(existing)) return;
    if (isCatalogCoverResolveCoolingDown(emulatorManagerCoverFailureUntilRef.current, cacheKey)) return;

    emulatorManagerCoverPendingRef.current[cacheKey] = true;
    try {
      const resolvedCover: CatalogCoverData = {
        cover_url: "",
        square_cover_url: "",
        source: "managed_emulator_static",
        matched_title: String(pseudoItem.title || "").trim(),
        app_id: Number(pseudoItem.app_id || 0),
        protondb_tier: "",
        cached: true,
      };
      delete emulatorManagerCoverFailureUntilRef.current[cacheKey];
      emulatorManagerCoverMapRef.current = {
        ...emulatorManagerCoverMapRef.current,
        [cacheKey]: resolvedCover,
      };
      setEmulatorManagerCoverMap((prev) => ({ ...prev, [cacheKey]: resolvedCover }));
    } catch {
      emulatorManagerCoverFailureUntilRef.current[cacheKey] = Date.now() + CATALOG_COVER_FAILURE_COOLDOWN_MS;
    } finally {
      delete emulatorManagerCoverPendingRef.current[cacheKey];
    }
  }, []);

  const pumpEmulatorManagerCoverQueue = useCallback(() => {
    while (
      activeTab === "emulator"
      && emulatorManagerCoverActiveCountRef.current < SETTINGS_EMULATOR_COVER_QUEUE_CONCURRENCY
      && emulatorManagerCoverQueueRef.current.length > 0
    ) {
      const next = emulatorManagerCoverQueueRef.current.shift();
      if (!next) continue;

      const pseudoItem = buildEmulatorManagerCatalogPseudoItem(next);
      const cacheKey = catalogCoverCacheKey(pseudoItem);
      if (!cacheKey) continue;
      delete emulatorManagerCoverQueuedRef.current[cacheKey];

      if (emulatorManagerCoverPendingRef.current[cacheKey]) continue;
      const existing = emulatorManagerCoverMapRef.current[cacheKey];
      if (existing && hasPositiveCatalogCoverData(existing)) continue;
      if (isCatalogCoverResolveCoolingDown(emulatorManagerCoverFailureUntilRef.current, cacheKey)) continue;

      emulatorManagerCoverActiveCountRef.current += 1;
      void ensureEmulatorManagerCover(next).finally(() => {
        emulatorManagerCoverActiveCountRef.current = Math.max(0, emulatorManagerCoverActiveCountRef.current - 1);
        window.setTimeout(() => {
          pumpEmulatorManagerCoverQueue();
        }, SETTINGS_EMULATOR_COVER_QUEUE_DELAY_MS);
      });
      break;
    }
  }, [activeTab, ensureEmulatorManagerCover]);

  const enqueueEmulatorManagerCover = useCallback(
    (emulator: EmulatorManagerData | null | undefined) => {
      if (!emulator) return;
      const pseudoItem = buildEmulatorManagerCatalogPseudoItem(emulator);
      const cacheKey = catalogCoverCacheKey(pseudoItem);
      if (!cacheKey) return;
      if (emulatorManagerCoverQueuedRef.current[cacheKey]) return;
      if (emulatorManagerCoverPendingRef.current[cacheKey]) return;
      const existing = emulatorManagerCoverMapRef.current[cacheKey];
      if (existing && hasPositiveCatalogCoverData(existing)) return;
      if (isCatalogCoverResolveCoolingDown(emulatorManagerCoverFailureUntilRef.current, cacheKey)) return;

      emulatorManagerCoverQueuedRef.current[cacheKey] = true;
      emulatorManagerCoverQueueRef.current.push(emulator);
      pumpEmulatorManagerCoverQueue();
    },
    [pumpEmulatorManagerCoverQueue],
  );

  useEffect(() => {
    emulatorManagerCoverQueueRef.current = [];
    emulatorManagerCoverQueuedRef.current = {};
    emulatorManagerCoverActiveCountRef.current = 0;
    if (activeTab !== "emulator") return;
    for (const emulator of EMULATOR_MANAGER_LIST) {
      enqueueEmulatorManagerCover(emulator);
    }
  }, [activeTab, enqueueEmulatorManagerCover]);

  const refreshSettings = useCallback(async () => {
	    const result = await withTimeout(
	      getTianyiPanelState(),
	      PANEL_REQUEST_TIMEOUT_MS,
	      "读取设置超时，请稍后重试",
	    );
	    if (result.status !== "success" || !result.data) {
	      throw new Error(result.message || "读取设置失败");
	    }
	    const next = Object.assign({}, EMPTY_SETTINGS, result.data.settings || {});
	    setSettings(next);
      setAlistBaseUrlDraft(String(next.alist_base_url || "").trim());
      setAlistTokenDraft(String(next.alist_token || "").trim());
      setAlistRemotePathDraft(String(next.alist_remote_path || "").trim());
	    setUiPrefsFromSettings(next);
	    setLogin(result.data.login || EMPTY_STATE.login);
      setQuarkLogin((result.data as unknown as { quark_login?: LoginState }).quark_login || EMPTY_STATE.quark_login);
	    setBaiduLogin(result.data.baidu_login || EMPTY_STATE.baidu_login);
	    setBaiduOpenapiLogin(
	      (result.data as unknown as { baidu_openapi_login?: BaiduOpenApiLoginState }).baidu_openapi_login ||
	        EMPTY_STATE.baidu_openapi_login,
	    );
	    setBaiduAlistAuthLogin(
	      (result.data as unknown as { baidu_alist_auth_login?: BaiduAlistAuthLoginState }).baidu_alist_auth_login ||
	        EMPTY_STATE.baidu_alist_auth_login,
	    );
	    setCtfileLogin((result.data as unknown as { ctfile_login?: CtfileLoginState }).ctfile_login || EMPTY_STATE.ctfile_login);
	    setBaiduLoginCapture((result.data.baidu_login_capture as Record<string, unknown>) || {});
	    setSplitDraft(Math.max(1, Math.min(64, Number(next.split_count || 16))));
	  }, []);

  const queryQqdocsLoginState = useCallback(async (forceRefresh: boolean = false): Promise<QqdocsLoginState> => {
    const result = await withTimeout(
      checkQqdocsLoginStateRpc(forceRefresh ? { force_refresh: true } : undefined),
      PANEL_REQUEST_TIMEOUT_MS,
      "读取腾讯文档登录状态超时，请稍后重试",
    );
    if (result.status !== "success") {
      throw new Error(result.message || "读取腾讯文档登录状态失败");
    }
    return Object.assign({}, EMPTY_STATE.login, result.data || {}) as QqdocsLoginState;
  }, []);

  const refreshCatalogVersion = useCallback(async () => {
    try {
      const result = await withTimeout(
        getTianyiCatalogVersion(),
        PANEL_REQUEST_TIMEOUT_MS,
        "读取游戏列表版本超时，请稍后重试",
      );
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取游戏列表版本失败");
      }
      const nextDate = String(result.data.date || "").trim() || "2026-02-23";
      setCatalogDate(nextDate);
      setCatalogCsvPath(String(result.data.csv_path || ""));
    } catch {
      // 忽略读取失败，回退默认日期，避免阻塞设置页展示。
      setCatalogDate((prev) => String(prev || "").trim() || "2026-02-23");
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "account" || checkingQqdocsLogin) return;
    let alive = true;
    let timer: number | null = null;
    const refresh = async () => {
      try {
        const next = await queryQqdocsLoginState(true);
        if (!alive || !settingsMountedRef.current) return;
        setQqdocsLogin(next);
      } catch (error) {
        if (!alive || !settingsMountedRef.current) return;
        setQqdocsLogin({ ...EMPTY_STATE.login, message: getErrorMessage(error) });
      }
    };
    void refresh();
    timer = window.setInterval(() => {
      void refresh();
    }, 5000);
    return () => {
      alive = false;
      if (timer !== null) {
        window.clearInterval(timer);
      }
    };
  }, [activeTab, checkingQqdocsLogin, queryQqdocsLoginState]);

  const onUpdateCatalog = useCallback(async () => {
    if (updatingCatalog) return;
    setUpdatingCatalog(true);
    try {
      const result = await withTimeout(
        updateTianyiCatalog(),
        CATALOG_UPDATE_REQUEST_TIMEOUT_MS,
        "更新游戏列表超时，请稍后重试",
      );
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "更新游戏列表失败");
      }
      const payload = result.data;
      const nextDate = String(payload.date || "").trim() || "2026-02-23";
      setCatalogDate(nextDate);
      setCatalogCsvPath(String(payload.csv_path || ""));
      toaster.toast({ title: "DeckyStore", body: String(payload.message || (payload.updated ? `已更新到 ${nextDate}` : `当前已是最新：${nextDate}`)) });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setUpdatingCatalog(false);
    }
  }, [updatingCatalog]);

  const refreshPluginReleaseDownloadStatus = useCallback(async () => {
    const result = await getPluginReleaseDownloadStatus();
    if (result.status !== "success") {
      throw new Error(result.message || "读取插件更新状态失败");
    }
    const nextState = normalizePluginReleaseDownloadState(result.data?.state);
    const nextSignature = JSON.stringify(nextState);
    if (pluginReleaseStateSignatureRef.current === nextSignature) return;
    const previous = pluginReleaseStateRef.current;
    pluginReleaseStateSignatureRef.current = nextSignature;
    pluginReleaseStateRef.current = nextState;
    setPluginReleaseState(nextState);
    if (previous.running && !nextState.running && nextState.message) {
      toaster.toast({ title: "DeckyStore", body: nextState.message });
      if (nextState.stage === "completed") {
        showRestartSteamPrompt({
          id: `plugin-update:${nextState.latest_version || nextState.target_path || Date.now()}`,
          message: `DeckyStore 已更新到 ${nextState.latest_version ? `v${nextState.latest_version}` : "最新版本"}，重启 Steam 后加载新版本。`,
        });
      }
    }
  }, []);

  const onCheckPluginReleaseUpdate = useCallback(async () => {
    if (checkingPluginRelease || pluginReleaseState.running) return;
    setCheckingPluginRelease(true);
    try {
      const result = await withTimeout(
        checkPluginReleaseUpdate(),
        30000,
        "检查插件更新超时，请稍后重试",
      );
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "检查插件更新失败");
      }

      const payload = result.data;
      const nextState = normalizePluginReleaseDownloadState(payload.state);
      const nextSignature = JSON.stringify(nextState);
      pluginReleaseStateSignatureRef.current = nextSignature;
      pluginReleaseStateRef.current = nextState;
      setPluginReleaseState(nextState);

      if (!payload.checked && nextState.stage === "error") {
        throw new Error(payload.message || nextState.message || "检查插件更新失败");
      }
      if (!payload.has_update) {
        toaster.toast({ title: "DeckyStore", body: String(payload.message || nextState.message || "当前已是最新版本") });
        return;
      }

      const Modal = (props: { closeModal?: () => void }) => (
        <ConfirmModal
          strTitle="发现插件更新"
          strOKButtonText="下载并覆盖安装"
          strCancelButtonText="取消"
          onOK={() => {
            props.closeModal?.();
            void (async () => {
              try {
                const downloadResult = await startPluginReleaseDownload();
                if (downloadResult.status !== "success" || !downloadResult.data) {
                  throw new Error(downloadResult.message || "启动插件更新下载失败");
                }
                const startedState = normalizePluginReleaseDownloadState(downloadResult.data.state);
                const startedSignature = JSON.stringify(startedState);
                pluginReleaseStateSignatureRef.current = startedSignature;
                pluginReleaseStateRef.current = startedState;
                setPluginReleaseState(startedState);
                toaster.toast({
                  title: "DeckyStore",
                  body: String(downloadResult.data.message || "已开始下载插件更新包"),
                });
                await refreshPluginReleaseDownloadStatus();
              } catch (error) {
                toaster.toast({ title: "DeckyStore", body: String(error) });
              }
            })();
          }}
          onCancel={() => {
            props.closeModal?.();
          }}
        >
          <div style={{ fontSize: "13px", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
            {[
              `当前版本：${nextState.current_version || "-"}`,
              `最新版本：${nextState.latest_version || "-"}`,
              `资源文件：${nextState.asset_name || "-"}`,
              nextState.release_name ? `来源：${nextState.release_name}` : "",
              "",
              "将从已配置的 DeckyStore 更新源下载并校验安装包。",
              "下载完成后会自动解压，并覆盖当前插件目录。",
              "完成后请重启 Decky。",
            ]
              .filter(Boolean)
              .join("\n")}
          </div>
        </ConfirmModal>
      );
      showModal(<Modal />);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setCheckingPluginRelease(false);
    }
  }, [checkingPluginRelease, pluginReleaseState.running, refreshPluginReleaseDownloadStatus]);

  const refreshCloudSaveUploadStatus = useCallback(async () => {
    const result = await getTianyiCloudSaveUploadStatus();
    if (result.status !== "success") {
      throw new Error(result.message || "读取云存档状态失败");
    }
    const nextState = normalizeCloudSaveUploadState(result.data?.state);
    const nextSignature = JSON.stringify(nextState);
    if (cloudSaveUploadStateSignatureRef.current === nextSignature) return;
    cloudSaveUploadStateSignatureRef.current = nextSignature;
    setCloudSaveUploadState(nextState);
  }, []);

  const refreshRuntimeRepairStatus = useCallback(async () => {
    const result = await getTianyiRuntimeRepairStatus();
    if (result.status !== "success") {
      throw new Error(result.message || "读取运行库修复状态失败");
    }
    const nextState = normalizeRuntimeRepairState(result.data?.state);
    const nextSignature = JSON.stringify(nextState);
    if (runtimeRepairStateSignatureRef.current === nextSignature) return;
    runtimeRepairStateSignatureRef.current = nextSignature;
    setRuntimeRepairState(nextState);
  }, []);

  const onReimportMissingSteamGames = useCallback(async () => {
    if (reimportingMissingSteamGames) return;
    try {
      const result = await withTimeout(
        listTianyiMissingSteamImports(),
        PANEL_REQUEST_TIMEOUT_MS,
        "检测已安装游戏超时，请稍后重试",
      );
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "检测已安装游戏失败");
      }

      const items = Array.isArray(result.data.items) ? result.data.items : [];
      if (!items.length) {
        toaster.toast({ title: "DeckyStore", body: "未发现需要重新导入到 Steam 的已安装游戏" });
        return;
      }

      const lines = items.slice(0, 8).map((item) => {
        const title = String(item.title || item.game_id || "未命名游戏").trim();
        const reason = String(item.reason || "").trim();
        return `- ${title}${reason ? `｜${reason}` : ""}`;
      });
      const hiddenCount = Math.max(0, items.length - lines.length);

      const Modal = (props: { closeModal?: () => void }) => (
        <ConfirmModal
          strTitle="重新导入游戏"
          strDescription={
            `检测到 ${items.length} 款已安装但未正确加入 Steam 的游戏。` +
            `\n\n${lines.join("\n")}` +
            (hiddenCount > 0 ? `\n... 还有 ${hiddenCount} 款` : "") +
            "\n\n确认重新导入吗？导入完成后请重启 Decky。"
          }
          strOKButtonText="重新导入"
          strCancelButtonText="取消"
          onOK={() => {
            props.closeModal?.();
            void (async () => {
              setReimportingMissingSteamGames(true);
              try {
                const runResult = await withTimeout(
                  reimportTianyiMissingSteamImports(),
                  45000,
                  "重新导入游戏超时，请稍后重试",
                );
                if (runResult.status !== "success" || !runResult.data) {
                  throw new Error(runResult.message || "重新导入游戏失败");
                }

                const payload = runResult.data;
                const importedCount = Math.max(0, Number(payload.imported || 0));
                toaster.toast({
                  title: "DeckyStore",
                  body:
                    String(payload.message || "").trim() ||
                    `已重新导入 ${importedCount} 款游戏到 Steam`,
                });

                if (Boolean(payload.needs_restart)) {
                  showRestartSteamPrompt({
                    id: `steam-reimport:missing-games:${Date.now()}`,
                    message: `已重新导入 ${importedCount} 款游戏到 Steam 库，重启 Steam 后可立即生效。`,
                  });
                }
              } catch (error) {
                toaster.toast({ title: "DeckyStore", body: String(error) });
              } finally {
                setReimportingMissingSteamGames(false);
              }
            })();
          }}
          onCancel={() => {
            props.closeModal?.();
          }}
        />
      );
      showModal(<Modal />);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, [reimportingMissingSteamGames]);

  useEffect(() => {
    if (!pluginReleaseState.running) return;
    let alive = true;
    let timer = 0;
    const poll = async () => {
      if (!alive) return;
      try {
        await refreshPluginReleaseDownloadStatus();
      } catch {
        // 保留当前状态，避免下载中因为瞬时读取失败打断 UI。
      } finally {
        if (alive) timer = window.setTimeout(poll, 1200);
      }
    };
    timer = window.setTimeout(poll, 1200);
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [pluginReleaseState.running, refreshPluginReleaseDownloadStatus]);

  useEffect(() => {
    if (!cloudSaveUploadState.running) return;
    let alive = true;
    let timer = 0;
    const poll = async () => {
      if (!alive) return;
      try {
        await refreshCloudSaveUploadStatus();
      } catch {
        // 轮询失败时保留当前状态，避免干扰 UI。
      } finally {
        if (alive) timer = window.setTimeout(poll, 1200);
      }
    };
    timer = window.setTimeout(poll, 1200);
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [cloudSaveUploadState.running, refreshCloudSaveUploadStatus]);

  useEffect(() => {
    if (!runtimeRepairState.running) return;
    let alive = true;
    let timer = 0;
    const poll = async () => {
      if (!alive) return;
      try {
        await refreshRuntimeRepairStatus();
      } catch {
        // 轮询失败时保留当前状态，避免干扰 UI。
      } finally {
        if (alive) timer = window.setTimeout(poll, 1200);
      }
    };
    timer = window.setTimeout(poll, 1200);
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [refreshRuntimeRepairStatus, runtimeRepairState.running]);

  const savePatch = useCallback(
    async (patch: Partial<SettingsState>, successMessage = "设置已保存") => {
      if (saving) return;
      setSaving(true);
      const shouldPromptRestart =
        typeof patch.show_playtime_widget !== "undefined" &&
        Boolean(patch.show_playtime_widget) !== Boolean(settings.show_playtime_widget);
      try {
        const merged = Object.assign({}, settings, patch);
        const result = await setTianyiSettings(toPayload(merged, patch));
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "保存设置失败");
        }
	        const next = Object.assign({}, EMPTY_SETTINGS, result.data || {});
	        setSettings(next);
          setAlistBaseUrlDraft(String(next.alist_base_url || "").trim());
          setAlistTokenDraft(String(next.alist_token || "").trim());
          setAlistRemotePathDraft(String(next.alist_remote_path || "").trim());
	        setUiPrefsFromSettings(next);
	        setSplitDraft(Math.max(1, Math.min(64, Number(next.split_count || 16))));
	        toaster.toast({ title: "DeckyStore", body: successMessage });
	        if (shouldPromptRestart) {
	          showRestartSteamPrompt({
	            id: "settings:show-playtime-widget",
	            message: "“显示时长”设置已变更，重启 Steam 后可立即生效。",
	          });
	        }
	      } catch (error) {
	        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setSaving(false);
      }
    },
    [saving, settings],
  );

  const saveEmulatorCrtSetting = useCallback(
    async (enabled: boolean) => {
      if (saving) return;
      setSaving(true);
      try {
        const merged = Object.assign({}, settings, { emulator_crt_enabled: enabled });
        const libraryResult = await withTimeout(
          getTianyiLibraryUrl(),
          PANEL_REQUEST_TIMEOUT_MS,
          "启动本地设置服务超时，请稍后重试",
        );
        if (libraryResult.status !== "success") {
          throw new Error(libraryResult.message || "启动本地设置服务失败");
        }
        const libraryUrl = String(libraryResult.url || libraryResult.data?.url || "").trim();
        const response = await postFreedeckLocalJson(
          "/api/tianyi/settings",
          toPayload(merged, { emulator_crt_enabled: enabled }),
          libraryUrl,
        );
        const next = Object.assign({}, EMPTY_SETTINGS, (response.data as Record<string, unknown>) || {});
        setSettings(next);
        setUiPrefsFromSettings(next);
        setSplitDraft(Math.max(1, Math.min(64, Number(next.split_count || 16))));
        toaster.toast({
          title: "DeckyStore",
          body: enabled ? "已开启复古模拟器 CRT 滤镜" : "已关闭复古模拟器 CRT 滤镜",
        });
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setSaving(false);
      }
    },
    [saving, settings],
  );

  const onPickDownloadDir = useCallback(async () => {
    try {
      void frontendDebugLog({ message: "settings:pick_download_dir:click" });
      const selected = await pickFolder(settings.download_dir || "/home/deck");
      if (!selected) return;
      await savePatch({ download_dir: selected }, `下载目录已更新：${selected}`);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `选择下载目录失败：${error}` });
    }
  }, [savePatch, settings.download_dir]);

  const onPickInstallDir = useCallback(async () => {
    try {
      void frontendDebugLog({ message: "settings:pick_install_dir:click" });
      const selected = await pickFolder(settings.install_dir || settings.download_dir || "/home/deck");
      if (!selected) return;
      await savePatch({ install_dir: selected }, `安装目录已更新：${selected}`);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `选择安装目录失败：${error}` });
    }
  }, [savePatch, settings.download_dir, settings.install_dir]);

  const refreshSwitchEmulatorStatus = useCallback(async () => {
    try {
      const result = await getSwitchEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 Switch 模拟器状态失败");
      }
      setSwitchEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setSwitchEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshPs1EmulatorStatus = useCallback(async () => {
    try {
      const result = await getPs1EmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 PS1 模拟器状态失败");
      }
      setPs1EmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setPs1EmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshPs2EmulatorStatus = useCallback(async () => {
    try {
      const result = await getPs2EmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 PS2 模拟器状态失败");
      }
      setPs2EmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setPs2EmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshPs3EmulatorStatus = useCallback(async () => {
    try {
      const result = await getPs3EmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 PS3 模拟器状态失败");
      }
      setPs3EmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setPs3EmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshPspEmulatorStatus = useCallback(async () => {
    try {
      const result = await getPspEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 PSP 模拟器状态失败");
      }
      setPspEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setPspEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshFcEmulatorStatus = useCallback(async () => {
    try {
      const result = await getFcEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 FC 模拟器状态失败");
      }
      setFcEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setFcEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshMdEmulatorStatus = useCallback(async () => {
    try {
      const result = await getMdEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 MD 模拟器状态失败");
      }
      setMdEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setMdEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshGbaEmulatorStatus = useCallback(async () => {
    try {
      const result = await getGbaEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 GBA 模拟器状态失败");
      }
      setGbaEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setGbaEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refresh3dsEmulatorStatus = useCallback(async () => {
    try {
      const result = await get3dsEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 3DS 模拟器状态失败");
      }
      setThreedsEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setThreedsEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshNdsEmulatorStatus = useCallback(async () => {
    try {
      const result = await getNdsEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取 NDS 模拟器状态失败");
      }
      setNdsEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setNdsEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  const refreshArcadeEmulatorStatus = useCallback(async () => {
    try {
      const result = await getArcadeEmulatorStatus();
      if (result.status !== "success") {
        throw new Error(result.message || "读取街机模拟器状态失败");
      }
      setArcadeEmulatorStatus({
        installed: Boolean(result.data?.installed),
        exe_path: String(result.data?.exe_path || ""),
        message: String(result.data?.message || ""),
        loaded: true,
      });
    } catch {
      setArcadeEmulatorStatus((current) => ({ ...current, loaded: true }));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await refreshSettings();
        await refreshCatalogVersion();
        await refreshSwitchEmulatorStatus();
        await refreshPs1EmulatorStatus();
        await refreshPs2EmulatorStatus();
        await refreshPs3EmulatorStatus();
        await refreshPspEmulatorStatus();
        await refreshFcEmulatorStatus();
        await refreshMdEmulatorStatus();
        await refreshGbaEmulatorStatus();
        await refresh3dsEmulatorStatus();
        await refreshNdsEmulatorStatus();
        await refreshPluginReleaseDownloadStatus();
        await refreshCloudSaveUploadStatus();
        await refreshRuntimeRepairStatus();
      } catch (error) {
        if (alive) toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [
    refreshCatalogVersion,
    refreshPluginReleaseDownloadStatus,
    refreshSettings,
    refreshCloudSaveUploadStatus,
    refreshPs1EmulatorStatus,
    refreshPs2EmulatorStatus,
    refreshPs3EmulatorStatus,
    refreshPspEmulatorStatus,
    refreshFcEmulatorStatus,
    refreshMdEmulatorStatus,
    refreshGbaEmulatorStatus,
    refresh3dsEmulatorStatus,
    refreshNdsEmulatorStatus,
    refreshRuntimeRepairStatus,
    refreshSwitchEmulatorStatus,
  ]);

  const fetchMediaMounts = useCallback(async (): Promise<StorageMount[] | null> => {
    if (checkingMediaMounts) return null;
    setCheckingMediaMounts(true);
    try {
      const result = await listMediaMounts();
      if (result.status !== "success") {
        throw new Error(result.message || "读取外接存储失败");
      }
      const mounts = Array.isArray(result.data?.mounts) ? result.data?.mounts : [];
      return mounts
        .map((mount) => ({
          ...mount,
          path: String(mount.path || "").trim(),
          label: typeof mount.label === "string" ? mount.label : undefined,
        }))
        .filter((mount) => Boolean(mount.path));
    } finally {
      setCheckingMediaMounts(false);
    }
  }, [checkingMediaMounts]);

  const onUseDownloadDirFromMedia = useCallback(async () => {
    try {
      void frontendDebugLog({ message: "settings:sd_download_dir:click" });
      const mounts = await fetchMediaMounts();
      if (!mounts) return;
      if (mounts.length <= 0) {
        toaster.toast({ title: "DeckyStore", body: "未检测到外接设备（/run/media）" });
        return;
      }

      const applyMount = (mount: StorageMount) => {
        const base = String(mount.path || "").trim();
        if (!base) return;
        const target = `${base}/Game`;
        void frontendDebugLog({ message: "settings:sd_download_dir:apply", details: target });
        void savePatch({ download_dir: target }, `下载目录已更新：${target}`);
      };

      if (mounts.length === 1) {
        applyMount(mounts[0]);
        return;
      }

      showModal(
        <StorageMountSelectModal
          title="选择外接设备"
          description="请选择要作为下载目录的外接设备，Freedeck 将使用：<挂载点>/Game"
          mounts={mounts}
          onConfirm={applyMount}
        />,
      );
    } catch (error) {
      void frontendDebugLog({ message: "settings:sd_download_dir:error", details: String(error) });
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, [fetchMediaMounts, savePatch]);

  const onUseInstallDirFromMedia = useCallback(async () => {
    try {
      void frontendDebugLog({ message: "settings:sd_install_dir:click" });
      const mounts = await fetchMediaMounts();
      if (!mounts) return;
      if (mounts.length <= 0) {
        toaster.toast({ title: "DeckyStore", body: "未检测到外接设备（/run/media）" });
        return;
      }

      const applyMount = (mount: StorageMount) => {
        const base = String(mount.path || "").trim();
        if (!base) return;
        const target = `${base}/Game/installed`;
        void frontendDebugLog({ message: "settings:sd_install_dir:apply", details: target });
        void savePatch({ install_dir: target }, `安装目录已更新：${target}`);
      };

      if (mounts.length === 1) {
        applyMount(mounts[0]);
        return;
      }

      showModal(
        <StorageMountSelectModal
          title="选择外接设备"
          description="请选择要作为安装目录的外接设备，Freedeck 将使用：<挂载点>/Game/installed"
          mounts={mounts}
          onConfirm={applyMount}
        />,
      );
    } catch (error) {
      void frontendDebugLog({ message: "settings:sd_install_dir:error", details: String(error) });
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, [fetchMediaMounts, savePatch]);

  const onSaveSplit = useCallback(async () => {
    const value = Number(splitDraft);
    if (!Number.isFinite(value) || value < 1 || value > 64) {
      toaster.toast({ title: "DeckyStore", body: "分片数必须在 1 到 64 之间" });
      return;
    }
    await savePatch({ split_count: value }, "下载参数已更新");
  }, [savePatch, splitDraft]);

  const onClearLogin = useCallback(async () => {
    if (clearingLogin) return;
    setClearingLogin(true);
    try {
      const result = await clearTianyiLogin();
      if (result.status !== "success") {
        throw new Error(result.message || "注销失败");
      }
      await refreshSettings();
      await refreshCloudSaveUploadStatus();
      const body = String(result.data?.message || "已注销天翼云账号");
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setClearingLogin(false);
    }
  }, [clearingLogin, refreshCloudSaveUploadStatus, refreshSettings]);

  const onOpenQqdocsLogin = useCallback(async () => {
    if (checkingQqdocsLogin) return;
    const pollToken = qqdocsLoginPollTokenRef.current + 1;
    qqdocsLoginPollTokenRef.current = pollToken;
    setCheckingQqdocsLogin(true);
    try {
      const result = await getQqdocsLoginUrl();
      if (result.status !== "success") {
        throw new Error(describeOpenError(result, "获取腾讯文档登录地址失败"));
      }
      const baseUrl = String(result.url || result.data?.url || "").trim();
      if (!baseUrl) {
        throw new Error("腾讯文档登录地址为空");
      }
      openExternalUrl(withQuery(baseUrl, { ts: Date.now() }));
      toaster.toast({ title: "DeckyStore", body: "请在打开的页面完成腾讯文档登录，Freedeck 会自动检查登录态..." });

      const deadline = Date.now() + 120000;
      let detected = false;
      while (Date.now() < deadline && qqdocsLoginPollTokenRef.current === pollToken) {
        try {
          const next = await queryQqdocsLoginState(true);
          if (qqdocsLoginPollTokenRef.current !== pollToken || !settingsMountedRef.current) return;
          setQqdocsLogin(next);
          if (next.logged_in) {
            toaster.toast({ title: "DeckyStore", body: String(next.message || "已检测到腾讯文档网页登录态") });
            detected = true;
            break;
          }
        } catch (error) {
          if (qqdocsLoginPollTokenRef.current !== pollToken || !settingsMountedRef.current) return;
          setQqdocsLogin({ ...EMPTY_STATE.login, message: getErrorMessage(error) });
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1800));
      }

      if (!detected && qqdocsLoginPollTokenRef.current === pollToken && settingsMountedRef.current) {
        toaster.toast({
          title: "DeckyStore",
          body: "暂未检测到腾讯文档网页登录态，返回 Freedeck 后会继续自动刷新。",
        });
      }
    } catch (error) {
      const message = getErrorMessage(error);
      if (settingsMountedRef.current) {
        setQqdocsLogin({ ...EMPTY_STATE.login, message });
      }
      toaster.toast({ title: "DeckyStore", body: message });
    } finally {
      if (qqdocsLoginPollTokenRef.current === pollToken && settingsMountedRef.current) {
        setCheckingQqdocsLogin(false);
      }
    }
  }, [checkingQqdocsLogin, queryQqdocsLoginState]);

  const onOpenQuarkLogin = useCallback(async () => {
    try {
      const result = await getQuarkLoginUrl();
      if (result.status !== "success") {
        throw new Error(result.message || "获取夸克登录地址失败");
      }
      const url = String(result.url || result.data?.url || "https://pan.quark.cn/").trim();
      if (!url) {
        throw new Error("夸克登录地址为空");
      }
      openExternalUrl(url);
      toaster.toast({
        title: "DeckyStore",
        body: "请在浏览器完成夸克登录，然后复制 Cookie 回到 Freedeck 保存。",
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    }
  }, []);

  const onEditQuarkCookie = useCallback(() => {
    openSettingsTextFieldModal({
      title: "夸克 Cookie",
      description: "在浏览器登录夸克后，复制请求里的完整 Cookie 粘贴到这里保存。",
      value: String(quarkCookieDraft || ""),
      onChange: (next) => setQuarkCookieDraft(next),
    });
  }, [openSettingsTextFieldModal, quarkCookieDraft]);

  const onSaveQuarkCookie = useCallback(async () => {
    if (savingQuarkCookie) return;
    const cookie = String(quarkCookieDraft || "").trim();
    if (!cookie) {
      toaster.toast({ title: "DeckyStore", body: "请先粘贴夸克 Cookie" });
      return;
    }
    setSavingQuarkCookie(true);
    try {
      const result = await setQuarkCookie({ cookie });
      if (result.status !== "success") {
        throw new Error(result.message || "保存夸克 Cookie 失败");
      }
      await refreshSettings();
      setQuarkCookieDraft("");
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "夸克登录成功"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    } finally {
      setSavingQuarkCookie(false);
    }
  }, [quarkCookieDraft, refreshSettings, savingQuarkCookie]);

  const onClearQuarkLogin = useCallback(async () => {
    if (clearingQuarkLogin) return;
    setClearingQuarkLogin(true);
    try {
      const result = await clearQuarkLogin();
      if (result.status !== "success") {
        throw new Error(result.message || "注销夸克网盘失败");
      }
      await refreshSettings();
      setQuarkCookieDraft("");
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已注销夸克网盘账号"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    } finally {
      setClearingQuarkLogin(false);
    }
  }, [clearingQuarkLogin, refreshSettings]);

  const onBaiduLogin = useCallback(async () => {
    if (startingBaiduCapture) return;
    setStartingBaiduCapture(true);
    try {
      let openedOfficialAuthorize = false;
      if (BAIDU_COMPAT_UI_ENABLED) {
        await startBaiduLoginCapture({ timeout_seconds: 240 });
      }

      let url = "";
      if (BAIDU_OPENAPI_UI_ENABLED) {
        try {
          const authResult = await getBaiduOpenapiAuthorizeUrl();
          if (authResult.status === "success") {
            url = String(authResult.url || authResult.data?.url || "").trim();
          }
        } catch {
          // ignore and fall back to locally built authorize URL
        }
        if (!url) {
          toaster.toast({title:"百度网盘", body:"尚未配置 OpenAPI，使用网页登录"});
        }
        openedOfficialAuthorize = Boolean(url);
      }

      if (!url) {
        const urlResult = await getBaiduLoginUrl();
        if (urlResult.status !== "success") {
          throw new Error(urlResult.message || "获取百度网盘登录地址失败");
        }
        url = String(urlResult.url || urlResult.data?.url || "https://pan.baidu.com/").trim();
      }
      if (!url) {
        throw new Error("百度网盘登录地址为空");
      }

      toaster.toast({
        title: "DeckyStore",
        body: openedOfficialAuthorize
          ? (BAIDU_COMPAT_UI_ENABLED
              ? "已打开百度网盘官方授权页，并同时启动兼容网页登录态检测。授权完成后把 code 粘贴回来即可。"
              : "已打开百度网盘官方授权页，完成授权后把 code 粘贴回来即可。")
          : "请在打开的页面完成百度网盘登录（可扫码），然后返回 Freedeck 等待自动检测...",
      });
      openExternalUrl(url);
      await refreshSettings();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    } finally {
      setStartingBaiduCapture(false);
    }
  }, [refreshSettings, startingBaiduCapture]);

  const onClearBaiduLogin = useCallback(async () => {
    if (clearingBaiduLogin) return;
    setClearingBaiduLogin(true);
    try {
      const result = await clearBaiduLogin();
      if (result.status !== "success") {
        throw new Error(result.message || "注销失败");
      }
      await refreshSettings();
      const body = String(result.data?.message || "已注销百度网盘账号");
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    } finally {
      setClearingBaiduLogin(false);
    }
  }, [clearingBaiduLogin, refreshSettings]);

  const onClearUnifiedBaiduLogin = useCallback(async () => {
    if (clearingBaiduLogin || clearingBaiduOpenapiLogin) return;
    setClearingBaiduLogin(true);
    setClearingBaiduOpenapiLogin(true);
    try {
      const errors: string[] = [];
      let clearedOfficial = false;
      let clearedCompat = false;

      if (BAIDU_OPENAPI_UI_ENABLED) {
        const result = await clearBaiduOpenapiLogin();
        if (result.status !== "success") {
          errors.push(String(result.message || "清理百度网盘官方授权失败"));
        } else {
          clearedOfficial = true;
        }
      }

      if (BAIDU_COMPAT_UI_ENABLED) {
        const result = await clearBaiduLogin();
        if (result.status !== "success") {
          errors.push(String(result.message || "清理百度网盘兼容网页登录态失败"));
        } else {
          clearedCompat = true;
        }
      }

      await refreshSettings();
      setBaiduOpenapiAuthCodeDraft("");

      if (errors.length > 0) {
        throw new Error(errors.join("；"));
      }

      let body = "已清理百度网盘登录状态";
      if (clearedOfficial && clearedCompat) {
        body = "已清理百度网盘官方授权和兼容网页登录态";
      } else if (clearedOfficial) {
        body = "已清理百度网盘官方授权";
      } else if (clearedCompat) {
        body = "已清理百度网盘兼容网页登录态";
      }
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: getErrorMessage(error) });
    } finally {
      setClearingBaiduLogin(false);
      setClearingBaiduOpenapiLogin(false);
    }
  }, [
    clearingBaiduLogin,
    clearingBaiduOpenapiLogin,
    refreshSettings,
    setBaiduOpenapiAuthCodeDraft,
  ]);

  const onOpenBaiduOpenapiAuthorize = useCallback(async () => {
    try {
      updateBaiduOpenapiDraftStore({ appKey: "", secretKey: "" });
      let url = "";
      try {
        const result = await getBaiduOpenapiAuthorizeUrl();
        if (result.status === "success") {
          url = String(result.url || result.data?.url || "").trim();
        }
      } catch {
        // ignore and fall back to locally built authorize URL
      }
      if (!url) {
        throw new Error("请先配置百度 OpenAPI 应用");
      }
      if (!url) {
        throw new Error("授权地址为空");
      }
      toaster.toast({ title: "DeckyStore", body: "浏览器已打开百度网盘官方授权页。此流程不需要填写 App Key / Secret Key，完成授权后把授权码粘贴回来即可。" });
      openExternalUrl(url);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, []);

  const onOpenBaiduAlistAuthorize = useCallback(async () => {
    try {
      let url = "";
      try {
        const result = await getBaiduAlistAuthorizeUrl();
        if (result.status === "success") {
          url = String(result.url || result.data?.url || "").trim();
        }
      } catch {
        // ignore and fall back to locally built authorize URL
      }
      if (!url) {
        url = buildBaiduOauthAuthorizeUrl(BAIDU_OPENAPI_DEFAULT_APP_KEY, "freedeck_baidu_alist");
      }
      if (!url) {
        throw new Error("AList 授权地址为空");
      }
      toaster.toast({ title: "DeckyStore", body: "浏览器已打开百度网盘 AList 授权页，完成授权后把授权码粘贴回来即可。" });
      openExternalUrl(url);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, []);

  const onExchangeBaiduOpenapiCode = useCallback(async () => {
    if (exchangingBaiduOpenapiCode) return;
    const code = String(getBaiduOpenapiDraftStoreSnapshot().authCode || "").trim();
    if (!code) {
      toaster.toast({ title: "DeckyStore", body: "请先粘贴百度网盘官方授权码" });
      return;
    }
    setExchangingBaiduOpenapiCode(true);
    try {
      const result = await exchangeBaiduOpenapiCode({ code });
      if (result.status !== "success") {
        throw new Error(result.message || "授权码换取失败");
      }
      await refreshSettings();
      setBaiduOpenapiAuthCodeDraft("");
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "百度网盘官方授权成功"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setExchangingBaiduOpenapiCode(false);
    }
  }, [exchangingBaiduOpenapiCode, refreshSettings]);

  const onClearBaiduOpenapiLogin = useCallback(async () => {
    if (clearingBaiduOpenapiLogin) return;
    setClearingBaiduOpenapiLogin(true);
    try {
      const result = await clearBaiduOpenapiLogin();
      if (result.status !== "success") {
        throw new Error(result.message || "清理百度网盘官方授权失败");
      }
      await refreshSettings();
      toaster.toast({ title: "DeckyStore", body: String(result.data?.message || "已清理百度网盘官方授权") });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setClearingBaiduOpenapiLogin(false);
    }
  }, [clearingBaiduOpenapiLogin, refreshSettings]);

  const onExchangeBaiduAlistCode = useCallback(async () => {
    if (exchangingBaiduOpenapiCode) return;
    const code = String(getBaiduOpenapiDraftStoreSnapshot().authCode || "").trim();
    if (!code) {
      toaster.toast({ title: "DeckyStore", body: "请先粘贴百度网盘 AList 授权码" });
      return;
    }
    setExchangingBaiduOpenapiCode(true);
    try {
      const result = await exchangeBaiduAlistCode({ code });
      if (result.status !== "success") {
        throw new Error(result.message || "AList 授权码换取失败");
      }
      await refreshSettings();
      setBaiduOpenapiAuthCodeDraft("");
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "百度网盘 AList 授权成功"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setExchangingBaiduOpenapiCode(false);
    }
  }, [exchangingBaiduOpenapiCode, refreshSettings]);

  const onClearBaiduAlistAuth = useCallback(async () => {
    if (clearingBaiduOpenapiLogin) return;
    setClearingBaiduOpenapiLogin(true);
    try {
      const result = await clearBaiduAlistAuth();
      if (result.status !== "success") {
        throw new Error(result.message || "清理百度网盘 AList 授权失败");
      }
      await refreshSettings();
      toaster.toast({ title: "DeckyStore", body: String(result.data?.message || "已清理百度网盘 AList 授权") });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setClearingBaiduOpenapiLogin(false);
    }
  }, [clearingBaiduOpenapiLogin, refreshSettings]);

  const onStartBaiduOpenapiSpeedTest = useCallback(async () => {
    if (startingBaiduOpenapiSpeedTest) return;
    setStartingBaiduOpenapiSpeedTest(true);
    try {
      const result = await startBaiduOpenapiSpeedTest();
      if (result.status !== "success") {
        throw new Error(result.message || "启动百度官方网盘测速失败");
      }
      await refreshSettings();
      const pickedFile =
        (result.data?.picked_file as { name?: string; size_human?: string } | undefined) ||
        undefined;
      const fileName = String(pickedFile?.name || "").trim();
      const sizeText = String(pickedFile?.size_human || "").trim();
      const body =
        String(result.data?.message || "").trim() ||
        (fileName
          ? `已开始百度官方网盘测速：${fileName}${sizeText ? `（${sizeText}）` : ""}`
          : "已创建百度官方网盘测速任务");
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setStartingBaiduOpenapiSpeedTest(false);
    }
  }, [refreshSettings, startingBaiduOpenapiSpeedTest]);

  const onBenchmarkBaiduAlistSpeedTest = useCallback(async () => {
    if (benchmarkingBaiduAlistSpeedTest) return;
    setBenchmarkingBaiduAlistSpeedTest(true);
    try {
      const result = await benchmarkBaiduAlistSpeedTest();
      if (result.status !== "success") {
        throw new Error(result.message || "百度 AList 实验测速失败");
      }
      await refreshSettings();
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "百度 AList 实验测速已完成"),
      });
    } catch (error) {
      const message = String(error);
      toaster.toast({ title: "DeckyStore", body: message });
      openSettingsMessageModal("百度 AList 实验测速失败", message);
    } finally {
      setBenchmarkingBaiduAlistSpeedTest(false);
    }
  }, [benchmarkingBaiduAlistSpeedTest, openSettingsMessageModal, refreshSettings]);

  const onStartBaiduAlistSpeedTest = useCallback(async () => {
    if (startingBaiduAlistSpeedTest) return;
    setStartingBaiduAlistSpeedTest(true);
    try {
      const result = await startBaiduAlistSpeedTest();
      if (result.status !== "success") {
        throw new Error(result.message || "启动百度 AList 实验下载失败");
      }
      await refreshSettings();
      const pickedFile =
        (result.data?.picked_file as { name?: string; size_human?: string } | undefined) ||
        undefined;
      const fileName = String(pickedFile?.name || "").trim();
      const sizeText = String(pickedFile?.size_human || "").trim();
      const body =
        String(result.data?.message || "").trim() ||
        (fileName
          ? `已开始百度 AList 实验下载：${fileName}${sizeText ? `（${sizeText}）` : ""}`
          : "已创建百度 AList 实验下载任务");
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      const message = String(error);
      toaster.toast({ title: "DeckyStore", body: message });
      openSettingsMessageModal("百度 AList 实验下载失败", message);
    } finally {
      setStartingBaiduAlistSpeedTest(false);
    }
  }, [openSettingsMessageModal, refreshSettings, startingBaiduAlistSpeedTest]);

  const onCompareBaiduDownloadChannels = useCallback(async () => {
    if (comparingBaiduDownloadChannels) return;
    setComparingBaiduDownloadChannels(true);
    try {
      const result = await compareBaiduDownloadChannels();
      if (result.status !== "success") {
        throw new Error(result.message || "启动百度双链路对比测速失败");
      }
      await refreshSettings();
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "百度双链路对比测速已完成"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setComparingBaiduDownloadChannels(false);
    }
  }, [comparingBaiduDownloadChannels, refreshSettings]);

  const onEditBaiduOpenapiAuthCode = useCallback(() => {
    openSettingsTextFieldModal({
      title: "百度网盘授权码",
      description: "浏览器完成百度网盘网页授权后，把返回的 code 粘贴或输入到这里。",
      value: String(baiduOpenapiAuthCodeDraft || ""),
      onChange: (next) => setBaiduOpenapiAuthCodeDraft(next),
    });
  }, [baiduOpenapiAuthCodeDraft, openSettingsTextFieldModal]);

  const onInputAndExchangeBaiduOpenapiCode = useCallback(() => {
    if (!BAIDU_OPENAPI_UI_ENABLED || exchangingBaiduOpenapiCode) return;
    openSettingsTextFieldModal({
      title: "百度网盘授权码",
      description: "浏览器完成百度网盘官方授权后，把返回的 code 粘贴到这里。点击“完成授权”后会自动换取 token。",
      value: String(baiduOpenapiAuthCodeDraft || ""),
      okText: "完成授权",
      onChange: (next) => setBaiduOpenapiAuthCodeDraft(next),
      onSubmit: async (nextValue) => {
        const code = String(nextValue || "").trim();
        if (!code) {
          throw new Error("请先输入百度网盘授权码");
        }
        setExchangingBaiduOpenapiCode(true);
        try {
          const result = await exchangeBaiduOpenapiCode({ code });
          if (result.status !== "success") {
            throw new Error(result.message || "授权码换取失败");
          }
          await refreshSettings();
          setBaiduOpenapiAuthCodeDraft("");
          toaster.toast({
            title: "DeckyStore",
            body: String(result.data?.message || "百度网盘官方授权成功"),
          });
        } finally {
          setExchangingBaiduOpenapiCode(false);
        }
      },
    });
  }, [baiduOpenapiAuthCodeDraft, exchangingBaiduOpenapiCode, openSettingsTextFieldModal, refreshSettings, toaster]);

  const onOpenCtfileGuide = useCallback(async () => {
    try {
      const urlResult = await getCtfileLoginGuideUrl();
      const url = urlResult.url || urlResult.data?.url || "https://ctfile.qinlili.bid/";
      toaster.toast({ title: "DeckyStore", body: "请在打开的页面完成登录并复制 token(session_id) 回来粘贴保存。" });
      openExternalUrl(url);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    }
  }, []);

  const onDownloadSwitchEmulator = useCallback(async () => {
    if (downloadingSwitchEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingSwitchEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 Switch 模拟器下载任务..." });
      const result = await downloadSwitchEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({ title: "DeckyStore", body: "已开始下载 Switch 模拟器，可在插件主页“下载列表”查看进度" });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 Switch 模拟器失败：${error}` });
    } finally {
      setDownloadingSwitchEmulator(false);
    }
  }, [downloadingSwitchEmulator, settings.download_dir, settings.install_dir]);

  const onDownloadPs1Emulator = useCallback(async () => {
    if (downloadingPs1Emulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingPs1Emulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 PS1 模拟器下载任务..." });
      const result = await downloadPs1Emulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建安装任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 PS1 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 PS1 模拟器失败：${error}` });
    } finally {
      setDownloadingPs1Emulator(false);
    }
  }, [downloadingPs1Emulator, settings.download_dir, settings.install_dir]);

  const onDownloadPs2Emulator = useCallback(async () => {
    if (downloadingPs2Emulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingPs2Emulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 PS2 模拟器下载任务..." });
      const result = await downloadPs2Emulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 PS2 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 PS2 模拟器失败：${error}` });
    } finally {
      setDownloadingPs2Emulator(false);
    }
  }, [downloadingPs2Emulator, settings.download_dir, settings.install_dir]);

  const onDownloadPs3Emulator = useCallback(async () => {
    if (downloadingPs3Emulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingPs3Emulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 PS3 模拟器下载任务..." });
      const result = await downloadPs3Emulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 PS3 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 PS3 模拟器失败：${error}` });
    } finally {
      setDownloadingPs3Emulator(false);
    }
  }, [downloadingPs3Emulator, settings.download_dir, settings.install_dir]);

  const onDownloadPspEmulator = useCallback(async () => {
    if (downloadingPspEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingPspEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 PSP 模拟器下载任务..." });
      const result = await downloadPspEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 PSP 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 PSP 模拟器失败：${error}` });
    } finally {
      setDownloadingPspEmulator(false);
    }
  }, [downloadingPspEmulator, settings.download_dir, settings.install_dir]);

  const onDownloadFcEmulator = useCallback(async () => {
    if (downloadingFcEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingFcEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 FC 模拟器下载任务..." });
      const result = await downloadFcEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 FC 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 FC 模拟器失败：${error}` });
    } finally {
      setDownloadingFcEmulator(false);
    }
  }, [downloadingFcEmulator, settings.download_dir, settings.install_dir]);

  const onDownloadMdEmulator = useCallback(async () => {
    if (downloadingMdEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingMdEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 MD 模拟器下载任务..." });
      const result = await downloadMdEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 MD 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 MD 模拟器失败：${normalizeEmulatorDownloadError(error, "MD")}` });
    } finally {
      setDownloadingMdEmulator(false);
    }
  }, [downloadingMdEmulator, settings.download_dir, settings.install_dir]);

  const onDownloadGbaEmulator = useCallback(async () => {
    if (downloadingGbaEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingGbaEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 GBA 模拟器下载任务..." });
      const result = await downloadGbaEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 GBA 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 GBA 模拟器失败：${error}` });
    } finally {
      setDownloadingGbaEmulator(false);
    }
  }, [downloadingGbaEmulator, settings.download_dir, settings.install_dir]);

  const onDownload3dsEmulator = useCallback(async () => {
    if (downloading3dsEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }
    if (!login.logged_in) {
      toaster.toast({ title: "DeckyStore", body: "请先登录天翼云账号" });
      return;
    }

    setDownloading3dsEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 3DS 模拟器下载任务..." });
      const result = await download3dsEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 3DS 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 3DS 模拟器失败：${normalizeEmulatorDownloadError(error, "3DS")}` });
    } finally {
      setDownloading3dsEmulator(false);
    }
  }, [downloading3dsEmulator, login.logged_in, settings.download_dir, settings.install_dir]);

  const onDownloadNdsEmulator = useCallback(async () => {
    if (downloadingNdsEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingNdsEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建 NDS 模拟器下载任务..." });
      const result = await downloadNdsEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载 NDS 模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载 NDS 模拟器失败：${error}` });
    } finally {
      setDownloadingNdsEmulator(false);
    }
  }, [downloadingNdsEmulator, settings.download_dir, settings.install_dir]);

  const onDownloadArcadeEmulator = useCallback(async () => {
    if (downloadingArcadeEmulator) return;

    const downloadDir = String(settings.download_dir || "").trim();
    const installDir = String(settings.install_dir || "").trim();
    if (!downloadDir || !installDir) {
      toaster.toast({ title: "DeckyStore", body: "请先在“路径”页设置下载目录与安装目录" });
      return;
    }

    setDownloadingArcadeEmulator(true);
    try {
      toaster.toast({ title: "DeckyStore", body: "正在创建街机模拟器下载任务..." });
      const result = await downloadArcadeEmulator({ download_dir: downloadDir, install_dir: installDir });
      if (result.status !== "success") {
        throw new Error(result.message || "创建下载任务失败");
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "已开始下载街机模拟器，可在插件主页“下载列表”查看进度"),
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `下载街机模拟器失败：${error}` });
    } finally {
      setDownloadingArcadeEmulator(false);
    }
  }, [downloadingArcadeEmulator, settings.download_dir, settings.install_dir]);

  const performUninstallManagedEmulator = useCallback(
    async (config: ManagedEmulatorCardConfig) => {
      const gameId = String(config.packageGameId || "").trim();
      const title = String(config.installLabel || config.title || gameId || "该模拟器").trim();
      if (!gameId || uninstallingEmulatorId) return;

      setUninstallingEmulatorId(gameId);
      try {
        const result = await uninstallTianyiInstalledGame({
          game_id: gameId,
          install_path: "",
          delete_files: true,
          delete_proton_files: false,
        });
        if (result.status !== "success") {
          throw new Error(result.message || "卸载失败");
        }
        toaster.toast({ title: "DeckyStore", body: `已卸载：${title}` });
        const warning = String(result.data?.warning || "").trim();
        if (warning) {
          toaster.toast({ title: "DeckyStore", body: warning });
        }
        await config.onRefreshStatus();
        const needsRestart = Boolean(result.data?.needs_restart);
        if (needsRestart) {
          showRestartSteamPrompt({
            id: `steam-uninstall:${gameId}`,
            message: `已卸载「${title}」，重启 Steam 后可立即同步库内条目。`,
          });
        }
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setUninstallingEmulatorId("");
      }
    },
    [uninstallingEmulatorId],
  );

  const onUninstallManagedEmulator = useCallback(
    (config: ManagedEmulatorCardConfig) => {
      if (!String(config.packageGameId || "").trim() || uninstallingEmulatorId) return;
      const title = String(config.installLabel || config.title || "该模拟器").trim();
      const Modal = (props: { closeModal?: () => void }) => (
        <ConfirmModal
          strTitle="确认卸载"
          strOKButtonText="确认卸载"
          strCancelButtonText="取消"
          onOK={() => {
            props.closeModal?.();
            void performUninstallManagedEmulator(config);
          }}
          onCancel={() => {
            props.closeModal?.();
          }}
        >
          <div style={{ fontSize: "13px", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
            {`确定卸载「${title}」吗？\n\n将删除对应模拟器安装目录，并移除 Steam 快捷方式。`}
          </div>
        </ConfirmModal>
      );
      showModal(<Modal />);
    },
    [performUninstallManagedEmulator, uninstallingEmulatorId],
  );

  const onOpenManagedEmulatorConfig = useCallback(
    (emulator: EmulatorManagerData, status: SwitchEmulatorStatusData & { loaded: boolean }) => {
      if (!status.loaded) {
        toaster.toast({ title: "DeckyStore", body: "正在读取模拟器状态，请稍后再试" });
        return;
      }
      if (!status.installed) {
        toaster.toast({ title: "DeckyStore", body: `请先安装 ${emulator.displayName} 模拟器，再进行配置` });
        return;
      }
      if (!supportsManagedEmulatorQuickConfig(emulator.platform)) {
        toaster.toast({ title: "DeckyStore", body: `${emulator.displayName} 当前暂未接入快捷配置流程` });
        return;
      }
      const modalTitle = `${emulator.displayName} 配置`;
      showModal(
        <EmulatorRepairSelectModal
          title={modalTitle}
          preferredPlatform={emulator.platform}
          statusPlaceholder="将优先解锁配置文件权限，并重新应用推荐配置"
        />,
        undefined,
        { strTitle: modalTitle, bNeverPopOut: true },
      );
    },
    [],
  );

  const onNavigateManagedEmulatorCard = useCallback(
    (emulatorId: string, button: number) => {
      const currentIndex = EMULATOR_MANAGER_LIST.findIndex((item) => item.id === emulatorId);
      if (currentIndex < 0) return false;
      if (button === GamepadButton.DIR_RIGHT) {
        const actionTargets = [
          emulatorManagerActionRefs.current[`${emulatorId}:0`] || null,
          emulatorManagerActionRefs.current[`${emulatorId}:1`] || null,
        ];
        const target =
          actionTargets.find((node) => {
            const buttonNode = node?.querySelector("button") as HTMLButtonElement | null;
            return node && (!buttonNode || !buttonNode.disabled);
          }) || null;
        focusNavigableElement(target || emulatorManagerCardRefs.current[emulatorId] || null);
        return true;
      }
      if (button === GamepadButton.DIR_LEFT) return true;
      if (button !== GamepadButton.DIR_UP && button !== GamepadButton.DIR_DOWN) return false;
      const nextIndex = currentIndex + (button === GamepadButton.DIR_UP ? -1 : 1);
      if (nextIndex < 0 || nextIndex >= EMULATOR_MANAGER_LIST.length) return true;
      focusNavigableElement(emulatorManagerCardRefs.current[EMULATOR_MANAGER_LIST[nextIndex]?.id || ""] || null);
      return true;
    },
    [],
  );

  const onNavigateManagedEmulatorAction = useCallback(
    (emulatorId: string, actionIndex: number, button: number) => {
      const resolveActionTarget = (targetEmulatorId: string, preferredIndex: number) => {
        const candidates = [
          emulatorManagerActionRefs.current[`${targetEmulatorId}:${preferredIndex}`] || null,
          emulatorManagerActionRefs.current[`${targetEmulatorId}:${preferredIndex === 0 ? 1 : 0}`] || null,
        ];
        const enabledAction =
          candidates.find((node) => {
            const buttonNode = node?.querySelector("button") as HTMLButtonElement | null;
            return node && (!buttonNode || !buttonNode.disabled);
          }) || null;
        return enabledAction || emulatorManagerCardRefs.current[targetEmulatorId] || null;
      };

      const currentActionRefs = [
        emulatorManagerActionRefs.current[`${emulatorId}:0`] || null,
        emulatorManagerActionRefs.current[`${emulatorId}:1`] || null,
      ];
      if (button === GamepadButton.DIR_LEFT || button === GamepadButton.DIR_RIGHT) {
        if (button === GamepadButton.DIR_LEFT && actionIndex <= 0) {
          focusNavigableElement(emulatorManagerCardRefs.current[emulatorId] || null);
          return true;
        }
        if (button === GamepadButton.DIR_RIGHT && actionIndex >= currentActionRefs.length - 1) {
          return true;
        }
        return handleHorizontalGamepadRowNavigation(button, currentActionRefs, actionIndex, false);
      }

      if (button !== GamepadButton.DIR_UP && button !== GamepadButton.DIR_DOWN) return false;

      const currentIndex = EMULATOR_MANAGER_LIST.findIndex((item) => item.id === emulatorId);
      if (currentIndex < 0) return false;
      const nextIndex = currentIndex + (button === GamepadButton.DIR_UP ? -1 : 1);
      if (nextIndex < 0) {
        focusNavigableElement(emulatorManagerCardRefs.current[emulatorId] || null);
        return true;
      }
      if (nextIndex >= EMULATOR_MANAGER_LIST.length) {
        focusNavigableElement(emulatorManagerCardRefs.current[emulatorId] || null);
        return true;
      }
      const nextId = EMULATOR_MANAGER_LIST[nextIndex]?.id || "";
      const target = resolveActionTarget(nextId, actionIndex);
      if (!target) return false;
      focusNavigableElement(target);
      return true;
    },
    [],
  );

  const renderEmulatorManagerSection = useCallback(() => {
    const statusMap: Record<string, SwitchEmulatorStatusData & { loaded: boolean }> = {
      switch_emulator: switchEmulatorStatus,
      ps1_emulator: ps1EmulatorStatus,
      ps2_emulator: ps2EmulatorStatus,
      ps3_emulator: ps3EmulatorStatus,
      psp_emulator: pspEmulatorStatus,
      "3ds_emulator": threedsEmulatorStatus,
      gba_emulator: gbaEmulatorStatus,
      nds_emulator: ndsEmulatorStatus,
      fc_emulator: fcEmulatorStatus,
      md_emulator: mdEmulatorStatus,
      arcade_emulator: arcadeEmulatorStatus,
    };
    const downloadingMap: Record<string, boolean> = {
      switch_emulator: downloadingSwitchEmulator,
      ps1_emulator: downloadingPs1Emulator,
      ps2_emulator: downloadingPs2Emulator,
      ps3_emulator: downloadingPs3Emulator,
      psp_emulator: downloadingPspEmulator,
      "3ds_emulator": downloading3dsEmulator,
      gba_emulator: downloadingGbaEmulator,
      nds_emulator: downloadingNdsEmulator,
      fc_emulator: downloadingFcEmulator,
      md_emulator: downloadingMdEmulator,
      arcade_emulator: downloadingArcadeEmulator,
    };
    const downloadHandlers: Record<string, () => void> = {
      switch_emulator: onDownloadSwitchEmulator,
      ps1_emulator: onDownloadPs1Emulator,
      ps2_emulator: onDownloadPs2Emulator,
      ps3_emulator: onDownloadPs3Emulator,
      psp_emulator: onDownloadPspEmulator,
      "3ds_emulator": onDownload3dsEmulator,
      gba_emulator: onDownloadGbaEmulator,
      nds_emulator: onDownloadNdsEmulator,
      fc_emulator: onDownloadFcEmulator,
      md_emulator: onDownloadMdEmulator,
      arcade_emulator: onDownloadArcadeEmulator,
    };
    const refreshHandlers: Record<string, () => Promise<void>> = {
      switch_emulator: refreshSwitchEmulatorStatus,
      ps1_emulator: refreshPs1EmulatorStatus,
      ps2_emulator: refreshPs2EmulatorStatus,
      ps3_emulator: refreshPs3EmulatorStatus,
      psp_emulator: refreshPspEmulatorStatus,
      "3ds_emulator": refresh3dsEmulatorStatus,
      gba_emulator: refreshGbaEmulatorStatus,
      nds_emulator: refreshNdsEmulatorStatus,
      fc_emulator: refreshFcEmulatorStatus,
      md_emulator: refreshMdEmulatorStatus,
      arcade_emulator: refreshArcadeEmulatorStatus,
    };

    return (
      <PanelSection title="模拟器">
        <style>{`
          .freedeck-settings-emulator-card {
            width: 100%;
          }

          .freedeck-settings-emulator-card-focusable {
            width: 100%;
            display: block;
          }

          .freedeck-settings-emulator-card-surface {
            position: relative;
            width: 100%;
            min-height: 116px;
            overflow: hidden;
            border-radius: 0;
            border: 1px solid transparent;
            box-shadow: none;
            transition: border-color 160ms ease;
          }

          .freedeck-settings-emulator-card:focus-within .freedeck-settings-emulator-card-surface {
            transform: none;
            border-color: rgba(255, 255, 255, 0.18);
            box-shadow: none;
          }

          .freedeck-settings-emulator-card-backdrop {
            position: absolute;
            inset: 0;
            background-position: center;
            background-repeat: no-repeat;
            background-size: cover;
            transform: scale(1.03);
            filter: saturate(0.88);
          }

          .freedeck-settings-emulator-card-scrim {
            position: absolute;
            inset: 0;
            background:
              linear-gradient(90deg, rgba(7, 10, 14, 0.92) 0%, rgba(7, 10, 14, 0.78) 28%, rgba(7, 10, 14, 0.58) 62%, rgba(7, 10, 14, 0.84) 100%),
              linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0));
          }

          .freedeck-settings-emulator-card-body {
            position: relative;
            z-index: 1;
            display: flex;
            align-items: center;
            gap: 12px;
            height: 100%;
            padding: 12px;
            box-sizing: border-box;
          }

          .freedeck-settings-emulator-card-badges {
            display: flex;
            justify-content: flex-start;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
          }

          .freedeck-settings-emulator-status {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 22px;
            padding: 2px 7px;
            border-radius: 999px;
            font-size: 10px;
            line-height: 1.2;
            font-weight: 700;
            white-space: nowrap;
            backdrop-filter: blur(8px);
            color: rgba(236, 240, 244, 0.92);
            background: rgba(255, 255, 255, 0.08);
          }

          .freedeck-settings-emulator-status.is-installed {
            color: rgba(245, 247, 249, 0.96);
            background: rgba(255, 255, 255, 0.14);
          }

          .freedeck-settings-emulator-status.is-pending {
            color: rgba(220, 225, 232, 0.9);
            background: rgba(255, 255, 255, 0.06);
          }

          .freedeck-settings-emulator-status.is-busy {
            color: rgba(246, 246, 246, 0.94);
            background: rgba(255, 255, 255, 0.12);
          }

          .freedeck-settings-emulator-art-wrap {
            width: 56px;
            min-width: 56px;
            flex: 0 0 auto;
          }

          .freedeck-settings-emulator-cover {
            width: 56px;
            height: 84px;
            overflow: hidden;
            border-radius: 0;
            background: rgba(255,255,255,0.03);
            border: 1px solid rgba(255,255,255,0.06);
            box-shadow: none;
          }

          .freedeck-settings-emulator-cover-image {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center center;
          }

          .freedeck-settings-emulator-art-image {
            display: block;
            width: 100%;
            height: 100%;
            margin: 0 auto;
            object-fit: cover;
            object-position: center center;
            image-rendering: auto;
            filter: none;
          }

          .freedeck-settings-emulator-meta {
            display: grid;
            gap: 3px;
            min-width: 0;
            flex: 1 1 auto;
          }

          .freedeck-settings-emulator-platform {
            font-size: 10px;
            line-height: 1.2;
            font-weight: 700;
            color: rgba(227, 232, 238, 0.82);
            letter-spacing: 0.04em;
          }

          .freedeck-settings-emulator-title {
            min-width: 0;
            font-size: 15px;
            line-height: 1.16;
            font-weight: 850;
            letter-spacing: 0.02em;
            color: rgba(244, 246, 248, 0.95);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .freedeck-settings-emulator-brand {
            min-width: 0;
            font-size: 12px;
            line-height: 1.22;
            font-weight: 700;
            letter-spacing: 0.02em;
            color: rgba(229, 234, 239, 0.82);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .freedeck-settings-emulator-description {
            min-width: 0;
            font-size: 11px;
            line-height: 1.4;
            color: rgba(218, 224, 231, 0.72);
          }

          .freedeck-settings-emulator-actions {
            display: grid;
            grid-template-columns: repeat(2, minmax(96px, 1fr));
            gap: 8px;
            width: min(244px, 100%);
            flex: 0 0 244px;
          }

          .freedeck-settings-emulator-actions > button,
          .freedeck-settings-emulator-actions > div,
          .freedeck-settings-emulator-actions [role="button"] {
            width: 100%;
            min-width: 0;
          }

          .freedeck-settings-emulator-actions button {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-size: 11px;
          }

          @media (max-width: 640px) {
            .freedeck-settings-emulator-card-body {
              display: grid;
              grid-template-columns: 56px minmax(0, 1fr);
              align-items: center;
            }

            .freedeck-settings-emulator-actions {
              grid-column: 1 / -1;
              width: 100%;
              flex: 0 0 auto;
            }
          }
        `}</style>
        {EMULATOR_MANAGER_LIST.map((emulator) => {
          const status = statusMap[emulator.id];
          const downloading = downloadingMap[emulator.id];
          const onDownload = downloadHandlers[emulator.id];
          const onRefreshStatus = refreshHandlers[emulator.id];
          return (
            <PanelSectionRow key={emulator.id}>
              <EmulatorSquareCard
                emulator={emulator}
                cover={emulatorManagerCoverMap[catalogCoverCacheKey(buildEmulatorManagerCatalogPseudoItem(emulator))] || null}
                status={status}
                downloading={downloading}
                uninstalling={uninstallingEmulatorId === emulator.packageGameId}
                proxyBaseUrl={settingsProxyBaseUrl}
                cardRef={setEmulatorManagerCardRef(emulator.id)}
                primaryActionRef={setEmulatorManagerActionRef(emulator.id, 0)}
                secondaryActionRef={setEmulatorManagerActionRef(emulator.id, 1)}
                onNavigateCard={(button) => onNavigateManagedEmulatorCard(emulator.id, button)}
                onNavigateAction={(actionIndex, button) => onNavigateManagedEmulatorAction(emulator.id, actionIndex, button)}
                onDownload={() => onDownload?.()}
                onConfigure={() => onOpenManagedEmulatorConfig(emulator, status)}
                onUninstall={() => {
                  if (!onRefreshStatus) return;
                  onUninstallManagedEmulator({
                    packageGameId: emulator.packageGameId,
                    title: emulator.displayName,
                    installLabel: `${emulator.displayName} 模拟器`,
                    status,
                    downloading,
                    onDownload: () => onDownload?.(),
                    onRefreshStatus,
                  });
                }}
              />
            </PanelSectionRow>
          );
        })}
      </PanelSection>
    );
  }, [
    switchEmulatorStatus,
    ps1EmulatorStatus,
    ps2EmulatorStatus,
    ps3EmulatorStatus,
    pspEmulatorStatus,
    threedsEmulatorStatus,
    gbaEmulatorStatus,
    ndsEmulatorStatus,
    fcEmulatorStatus,
    mdEmulatorStatus,
    arcadeEmulatorStatus,
    downloadingSwitchEmulator,
    downloadingPs1Emulator,
    downloadingPs2Emulator,
    downloadingPs3Emulator,
    downloadingPspEmulator,
    downloading3dsEmulator,
    downloadingGbaEmulator,
    downloadingNdsEmulator,
    downloadingFcEmulator,
    downloadingMdEmulator,
    downloadingArcadeEmulator,
    onDownloadSwitchEmulator,
    onDownloadPs1Emulator,
    onDownloadPs2Emulator,
    onDownloadPs3Emulator,
    onDownloadPspEmulator,
    onDownload3dsEmulator,
    onDownloadGbaEmulator,
    onDownloadNdsEmulator,
    onDownloadFcEmulator,
    onDownloadMdEmulator,
    onDownloadArcadeEmulator,
    onUninstallManagedEmulator,
    onOpenManagedEmulatorConfig,
    onNavigateManagedEmulatorCard,
    onNavigateManagedEmulatorAction,
    refreshSwitchEmulatorStatus,
    refreshPs1EmulatorStatus,
    refreshPs2EmulatorStatus,
    refreshPs3EmulatorStatus,
    refreshPspEmulatorStatus,
    refresh3dsEmulatorStatus,
    refreshGbaEmulatorStatus,
    refreshNdsEmulatorStatus,
    refreshFcEmulatorStatus,
    refreshMdEmulatorStatus,
    refreshArcadeEmulatorStatus,
    emulatorManagerCoverMap,
    setEmulatorManagerCardRef,
    setEmulatorManagerActionRef,
    settingsProxyBaseUrl,
    uninstallingEmulatorId,
  ]);

  const onSaveCtfileToken = useCallback(async () => {
    if (savingCtfileToken) return;
    const token = String(ctfileTokenDraft || "").trim();
    if (!token) {
      toaster.toast({ title: "DeckyStore", body: "token 不能为空" });
      return;
    }
    setSavingCtfileToken(true);
    try {
      const result = await setCtfileToken({ token });
      if (result.status !== "success") {
        throw new Error(result.message || "保存 token 失败");
      }
      await refreshSettings();
      setCtfileTokenDraft("");
      toaster.toast({ title: "DeckyStore", body: String(result.data?.message || "CTFile token 已保存") });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setSavingCtfileToken(false);
    }
  }, [ctfileTokenDraft, refreshSettings, savingCtfileToken]);

  const onClearCtfileToken = useCallback(async () => {
    if (clearingCtfileToken) return;
    setClearingCtfileToken(true);
    try {
      const result = await clearCtfileToken();
      if (result.status !== "success") {
        throw new Error(result.message || "清除 token 失败");
      }
      await refreshSettings();
      setCtfileTokenDraft("");
      toaster.toast({ title: "DeckyStore", body: String(result.data?.message || "CTFile token 已清除") });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setClearingCtfileToken(false);
    }
  }, [clearingCtfileToken, refreshSettings]);

  const onEditAlistBaseUrl = useCallback(() => {
    openSettingsTextFieldModal({
      title: "AList 服务地址",
      description: "例如：http://127.0.0.1:5244 或你的 AList 域名。不要带结尾 /api/fs/get。",
      value: String(alistBaseUrlDraft || ""),
      onChange: (next) => setAlistBaseUrlDraft(next),
    });
  }, [alistBaseUrlDraft, openSettingsTextFieldModal]);

  const onEditAlistToken = useCallback(() => {
    openSettingsTextFieldModal({
      title: "AList Access Token",
      description: "输入 AList 后台生成的 Access Token。",
      value: String(alistTokenDraft || ""),
      password: true,
      onChange: (next) => setAlistTokenDraft(next),
    });
  }, [alistTokenDraft, openSettingsTextFieldModal]);

  const onEditAlistRemotePath = useCallback(() => {
    openSettingsTextFieldModal({
      title: "AList 远程文件路径",
      description: "填写要测速/下载的具体文件路径，例如 /百度网盘/我的资源/demo.iso",
      value: String(alistRemotePathDraft || ""),
      onChange: (next) => setAlistRemotePathDraft(next),
    });
  }, [alistRemotePathDraft, openSettingsTextFieldModal]);

  const onSaveAlistBackendConfig = useCallback(async () => {
    const baseUrl = String(alistBaseUrlDraft || "").trim();
    const token = String(alistTokenDraft || "").trim();
    const remotePath = String(alistRemotePathDraft || "").trim();
    if (!baseUrl || !token || !remotePath) {
      toaster.toast({ title: "DeckyStore", body: "请先填写完整的 AList 服务地址、Token 和远程文件路径" });
      return;
    }
    await savePatch(
      {
        alist_base_url: baseUrl,
        alist_token: token,
        alist_remote_path: remotePath,
      },
      "AList 配置已保存",
    );
  }, [alistBaseUrlDraft, alistRemotePathDraft, alistTokenDraft, savePatch]);

  const onBenchmarkAlistBackend = useCallback(async () => {
    if (benchmarkingAlistBackend) return;
    setBenchmarkingAlistBackend(true);
    try {
      const result = await benchmarkAlistBackendSpeedTest();
      if (result.status !== "success") {
        throw new Error(result.message || "AList 后端测速失败");
      }
      await refreshSettings();
      toaster.toast({
        title: "DeckyStore",
        body: String(result.data?.message || "AList 后端测速已完成"),
      });
    } catch (error) {
      const message = String(error);
      toaster.toast({ title: "DeckyStore", body: message });
      openSettingsMessageModal("AList 后端测速失败", message);
    } finally {
      setBenchmarkingAlistBackend(false);
    }
  }, [benchmarkingAlistBackend, openSettingsMessageModal, refreshSettings]);

  const onStartAlistBackendDownload = useCallback(async () => {
    if (startingAlistBackendDownload) return;
    setStartingAlistBackendDownload(true);
    try {
      const result = await startAlistBackendDownload();
      if (result.status !== "success") {
        throw new Error(result.message || "启动 AList 下载失败");
      }
      await refreshSettings();
      const pickedFile =
        (result.data?.picked_file as { name?: string; size_human?: string } | undefined) ||
        undefined;
      const fileName = String(pickedFile?.name || "").trim();
      const sizeText = String(pickedFile?.size_human || "").trim();
      const body =
        String(result.data?.message || "").trim() ||
        (fileName
          ? `已开始 AList 下载：${fileName}${sizeText ? `（${sizeText}）` : ""}`
          : "已创建 AList 下载任务");
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      const message = String(error);
      toaster.toast({ title: "DeckyStore", body: message });
      openSettingsMessageModal("AList 下载失败", message);
    } finally {
      setStartingAlistBackendDownload(false);
    }
  }, [openSettingsMessageModal, refreshSettings, startingAlistBackendDownload]);

  const cloudSaveUploadProvider = settings.cloud_save_prefer_baidu_openapi ? "baidu_openapi" : "tianyi";
  const cloudSaveUploadProviderLabel = formatProviderLabel(cloudSaveUploadProvider);
  const cloudSaveUploadLoginReady =
    cloudSaveUploadProvider === "baidu_openapi" ? Boolean(baiduOpenapiLogin.logged_in) : Boolean(login.logged_in);

  const onStartCloudSaveUpload = useCallback(async () => {
    if (startingCloudSaveUpload) return;
    setStartingCloudSaveUpload(true);
    try {
      const result = await startTianyiCloudSaveUpload();
      if (result.status !== "success") {
        throw new Error(result.message || "启动云存档上传失败");
      }
      const data = result.data;
      if (data?.state) {
        setCloudSaveUploadState(normalizeCloudSaveUploadState(data.state));
      }
      toaster.toast({
        title: "DeckyStore",
        body: String(data?.message || `云存档上传任务已启动（${cloudSaveUploadProviderLabel}）`),
      });
      await refreshCloudSaveUploadStatus();
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setStartingCloudSaveUpload(false);
    }
  }, [cloudSaveUploadProviderLabel, refreshCloudSaveUploadStatus, startingCloudSaveUpload]);

  const onStartRuntimeRepair = useCallback(
    async (gameIds: string[], packageIds: string[]) => {
      if (startingRuntimeRepair) return;
      setStartingRuntimeRepair(true);
      try {
        const result = await startTianyiRuntimeRepair({
          game_ids: (Array.isArray(gameIds) ? gameIds : []).map((item) => String(item || "").trim()).filter(Boolean),
          package_ids: (Array.isArray(packageIds) ? packageIds : []).map((item) => String(item || "").trim()).filter(Boolean),
        });
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "启动运行库修复失败");
        }
        if (result.data.state) {
          setRuntimeRepairState(normalizeRuntimeRepairState(result.data.state));
        }
        toaster.toast({ title: "DeckyStore", body: String(result.data.message || "运行库修复任务已启动") });
        await refreshRuntimeRepairStatus();
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setStartingRuntimeRepair(false);
      }
    },
    [refreshRuntimeRepairStatus, startingRuntimeRepair],
  );

  const onOpenRuntimeRepairWizard = useCallback(async () => {
    if (loadingRuntimeRepairWizard || startingRuntimeRepair || runtimeRepairState.running) return;
    setLoadingRuntimeRepairWizard(true);
    try {
      const [candidatesResult, packagesResult] = await Promise.all([
        withTimeout(
          listTianyiRuntimeRepairCandidates(),
          PANEL_REQUEST_TIMEOUT_MS,
          "读取可修复游戏超时，请稍后重试",
        ),
        withTimeout(
          listTianyiRuntimeRepairPackages(),
          PANEL_REQUEST_TIMEOUT_MS,
          "读取运行库包超时，请稍后重试",
        ),
      ]);
      if (candidatesResult.status !== "success" || !candidatesResult.data) {
        throw new Error(candidatesResult.message || "读取可修复游戏失败");
      }
      if (packagesResult.status !== "success" || !packagesResult.data) {
        throw new Error(packagesResult.message || "读取运行库包失败");
      }

      const candidates = Array.isArray(candidatesResult.data.games) ? candidatesResult.data.games : [];
      const packages = Array.isArray(packagesResult.data.packages) ? packagesResult.data.packages : [];
      const readyGameIds = candidates
        .filter((item) => Boolean(item.prefix_ready))
        .map((item) => String(item.game_id || "").trim())
        .filter(Boolean);
      const defaultPackageIds = (Array.isArray(packagesResult.data.default_package_ids) ? packagesResult.data.default_package_ids : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean);

      if (!candidates.length) {
        toaster.toast({ title: "DeckyStore", body: "未找到可修复的已安装 PC 游戏" });
        return;
      }
      if (!packages.length) {
        toaster.toast({ title: "DeckyStore", body: "未找到可用的运行库包" });
        return;
      }
      if (!readyGameIds.length) {
        toaster.toast({ title: "DeckyStore", body: "当前没有已生成 compatdata 的 PC 游戏，请先从 Steam 启动一次目标游戏" });
      }

      const openPackageModal = (selectedGameIds: string[]) => {
        window.setTimeout(() => {
          showModal(
            <RuntimeRepairPackageSelectModal
              packages={packages}
              defaultSelectedIds={defaultPackageIds}
              selectedGameCount={selectedGameIds.length}
              onConfirm={(selectedPackageIds) => {
                void onStartRuntimeRepair(selectedGameIds, selectedPackageIds);
              }}
            />,
          );
        }, 0);
      };

      showModal(
        <RuntimeRepairGameSelectModal
          candidates={candidates}
          initialSelectedIds={readyGameIds}
          onConfirm={openPackageModal}
        />,
      );
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setLoadingRuntimeRepairWizard(false);
    }
  }, [loadingRuntimeRepairWizard, onStartRuntimeRepair, runtimeRepairState.running, startingRuntimeRepair]);

  const onOpenCloudSaveRestoreModal = useCallback(() => {
    showModal(<CloudSaveRestoreModal loggedIn={Boolean(login.logged_in)} />, undefined, {
      strTitle: "下载云存档",
      bNeverPopOut: true,
    });
  }, [login.logged_in]);

  const onOpenLocalSaveImportModal = useCallback(() => {
    showModal(<LocalSaveImportModal />, undefined, {
      strTitle: "导入本地存档",
      bNeverPopOut: true,
    });
  }, []);

  const onOpenLocalSaveBackupModal = useCallback(() => {
    showModal(<LocalSaveBackupModal />, undefined, {
      strTitle: "本地存档备份",
      bNeverPopOut: true,
    });
  }, []);

  const pluginReleaseSummaryText = useMemo(() => {
    if (checkingPluginRelease && !pluginReleaseState.running) {
      return "正在检查 DeckyStore 更新…";
    }
    if (pluginReleaseState.running) {
      if (pluginReleaseState.stage === "installing") {
        return pluginReleaseState.message || "正在解压并覆盖当前插件目录...";
      }
      const downloaded = pluginReleaseState.downloaded_bytes > 0 ? formatBytes(pluginReleaseState.downloaded_bytes) : "0 B";
      const total =
        pluginReleaseState.total_bytes > 0 ? formatBytes(pluginReleaseState.total_bytes) : "未知大小";
      return `下载中：${downloaded} / ${total}`;
    }
    if (pluginReleaseState.stage === "completed") {
      return pluginReleaseState.message || (pluginReleaseState.target_path ? `已更新到：${pluginReleaseState.target_path}` : "插件更新已完成");
    }
    if (pluginReleaseState.stage === "ready" && pluginReleaseState.has_update) {
      return `发现新版本：${pluginReleaseState.latest_version || "-"}（当前 ${pluginReleaseState.current_version || "-"}）`;
    }
    if (pluginReleaseState.stage === "error") {
      return pluginReleaseState.message || "插件更新检查失败";
    }
    if (pluginReleaseState.latest_version) {
      return `当前版本：${pluginReleaseState.current_version || "-"}｜最新版本：${pluginReleaseState.latest_version || "-"}`;
    }
    return "从已配置的 DeckyStore 更新源检查版本，确认后下载并校验安装包。";
  }, [checkingPluginRelease, pluginReleaseState]);

  const pluginReleaseStatusLine = useMemo(() => {
    const parts = [pluginReleaseStageText(pluginReleaseState.stage)];
    if (pluginReleaseState.asset_name) parts.push(pluginReleaseState.asset_name);
    if (pluginReleaseState.latest_version) parts.push(`v${pluginReleaseState.latest_version}`);
    return parts.join("｜");
  }, [pluginReleaseState.asset_name, pluginReleaseState.latest_version, pluginReleaseState.stage]);

  const cloudSaveSummaryText = useMemo(() => {
    const current = cloudSaveUploadState;
    const activeProvider = String(current.provider || "").trim() || cloudSaveUploadProvider;
    const activeProviderLabel = formatProviderLabel(activeProvider);
    if (current.running) {
      const stage = cloudSaveStageText(current.stage);
      return `当前网盘：${activeProviderLabel}｜${stage}：${current.processed_games}/${current.total_games}，成功 ${current.uploaded}，跳过 ${current.skipped}，失败 ${current.failed}`;
    }
    const last = current.last_result;
    if (last && Number(last.finished_at || 0) > 0) {
      const stage = cloudSaveStageText(last.stage);
      const lastProviderLabel = formatProviderLabel(String(last.provider || "").trim() || activeProvider);
      return `默认网盘：${cloudSaveUploadProviderLabel}｜最近一次：${lastProviderLabel} ${stage}，成功 ${last.uploaded}，跳过 ${last.skipped}，失败 ${last.failed}`;
    }
    return `默认网盘：${cloudSaveUploadProviderLabel}｜尚未执行云存档上传`;
  }, [cloudSaveUploadProvider, cloudSaveUploadProviderLabel, cloudSaveUploadState]);

  const cloudSaveUploadItems = useMemo(() => {
    const current = Array.isArray(cloudSaveUploadState.results) ? cloudSaveUploadState.results : [];
    if (current.length > 0) return current;
    const last = (cloudSaveUploadState.last_result || {}) as CloudSaveLastResult;
    return Array.isArray(last.results) ? last.results : [];
  }, [cloudSaveUploadState]);

  const showCloudSaveUploadDetails = useCallback(() => {
    const items = cloudSaveUploadItems;
    if (!items.length) {
      toaster.toast({ title: "DeckyStore", body: "暂无可展示的云存档上传明细" });
      return;
    }

    const problems = items.filter((item) => {
      const status = String(item.status || "").trim().toLowerCase();
      return status === "skipped" || status === "failed";
    });
    const list = problems.length ? problems : items;
    const maxLines = 60;
    const lines = list.slice(0, maxLines).map((item) => {
      const title = String(item.game_title || item.game_key || item.game_id || "-");
      const statusText = cloudSaveItemStatusText(item.status);
      const reasonText = cloudSaveItemReasonText(item);
      const diag = (item.diagnostics || {}) as Record<string, unknown>;
      const shortcut = (diag["shortcut"] || {}) as Record<string, unknown>;
      const shortcutMessage = String(shortcut["message"] || "").trim();
      const extra = shortcutMessage && String(item.reason || "").trim().toLowerCase() === "prefix_unresolved" ? `｜${shortcutMessage}` : "";
      return `${statusText}｜${title}${reasonText ? `｜${reasonText}` : ""}${extra}`;
    });
    const hidden = Math.max(0, list.length - lines.length);
    const hint =
      problems.length > 0
        ? "提示：前缀未解析通常需要先从 Steam 启动一次该游戏（生成 compatdata），或检查快捷方式是否仍存在。"
        : "提示：点击“复制 JSON”可获得完整诊断信息。";

    showModal(
      <ConfirmModal
        strTitle="云存档上传明细"
        strDescription={`${hint}\n\n${lines.join("\n")}${hidden > 0 ? `\n... 还有 ${hidden} 条` : ""}`}
        strOKButtonText="关闭"
        strCancelButtonText="复制 JSON"
        onOK={() => {}}
        onCancel={() => {
          const last = cloudSaveUploadState.last_result as unknown as Record<string, unknown>;
          const payload =
            cloudSaveUploadState.running || Number(last?.["finished_at"] || 0) <= 0 ? (cloudSaveUploadState as unknown as Record<string, unknown>) : last;
          void (async () => {
            const ok = await copyToClipboard(JSON.stringify(payload, null, 2));
            toaster.toast({ title: "DeckyStore", body: ok ? "已复制云存档诊断 JSON" : "复制失败（系统不支持剪贴板）" });
          })();
        }}
      />,
    );
  }, [cloudSaveUploadItems, cloudSaveUploadState]);

  const runtimeRepairSummaryText = useMemo(() => {
    const current = runtimeRepairState;
    if (current.running) {
      return `修复中：${current.processed_games}/${current.total_games} 个游戏，${current.completed_steps}/${current.total_steps} 个步骤，成功 ${current.succeeded_steps}，跳过 ${current.skipped_steps}，失败 ${current.failed_steps}`;
    }
    const last = current.last_result;
    if (last && Number(last.finished_at || 0) > 0) {
      return `最近一次：${runtimeRepairStageText(last.stage)}，成功 ${last.succeeded_steps}，跳过 ${last.skipped_steps}，失败 ${last.failed_steps}`;
    }
    return "尚未执行运行库修复";
  }, [runtimeRepairState]);

  const runtimeRepairItems = useMemo(() => {
    const current = Array.isArray(runtimeRepairState.results) ? runtimeRepairState.results : [];
    if (current.length > 0) return current;
    const last = runtimeRepairState.last_result;
    return Array.isArray(last.results) ? last.results : [];
  }, [runtimeRepairState]);

  const runtimeRepairProgressValue = useMemo(() => {
    if (runtimeRepairState.running) {
      return clampProgress(runtimeRepairState.progress);
    }
    const last = runtimeRepairState.last_result;
    if (Number(last.finished_at || 0) <= 0) return 0;
    const totalSteps = Math.max(0, Number(last.total_steps || 0));
    const completedSteps = Math.max(0, Number(last.completed_steps || 0));
    return totalSteps > 0 ? clampProgress((completedSteps / totalSteps) * 100) : 100;
  }, [runtimeRepairState]);

  const runtimeRepairStatusLine = useMemo(() => {
    if (runtimeRepairState.running) {
      const gameTitle = String(runtimeRepairState.current_game_title || runtimeRepairState.current_game_id || "").trim() || "准备中";
      const packageLabel = String(runtimeRepairState.current_package_label || runtimeRepairState.current_package_id || "").trim() || "等待运行库";
      const message = String(runtimeRepairState.message || "").trim();
      return `当前：${gameTitle}｜${packageLabel}${message ? `｜${message}` : ""}`;
    }
    const last = runtimeRepairState.last_result;
    if (Number(last.finished_at || 0) > 0) {
      return String(last.message || runtimeRepairState.message || "运行库修复已结束");
    }
    return "未开始运行库修复";
  }, [runtimeRepairState]);

  const showRuntimeRepairDetails = useCallback(() => {
    if (!runtimeRepairItems.length) {
      toaster.toast({ title: "DeckyStore", body: "暂无可展示的运行库修复明细" });
      return;
    }

    const problems = runtimeRepairItems.filter((item) => String(item.status || "").trim().toLowerCase() !== "success");
    const list = problems.length ? problems : runtimeRepairItems;
    const maxLines = 60;
    const lines = list.slice(0, maxLines).map((item) => {
      const title = String(item.game_title || item.game_id || "-");
      const packageLabel = String(item.package_label || item.package_id || "-");
      const statusText = runtimeRepairResultStatusText(item.status);
      const message = String(item.message || item.reason || "").trim();
      const sourceType = String(item.source_type || "").trim();
      const returnCode = Number(item.return_code || 0);
      return `${statusText}｜${title}｜${packageLabel}${message ? `｜${message}` : ""}${sourceType ? `｜${sourceType}` : ""}${
        returnCode && returnCode !== 0 ? `｜code=${returnCode}` : ""
      }`;
    });
    const hidden = Math.max(0, list.length - lines.length);

    showModal(
      <ConfirmModal
        strTitle="运行库修复明细"
        strDescription={`${lines.join("\n")}${hidden > 0 ? `\n... 还有 ${hidden} 条` : ""}`}
        strOKButtonText="关闭"
        strCancelButtonText="复制 JSON"
        onOK={() => {}}
        onCancel={() => {
          const last = runtimeRepairState.last_result as unknown as Record<string, unknown>;
          const payload =
            runtimeRepairState.running || Number(last?.["finished_at"] || 0) <= 0 ? (runtimeRepairState as unknown as Record<string, unknown>) : last;
          void (async () => {
            const ok = await copyToClipboard(JSON.stringify(payload, null, 2));
            toaster.toast({ title: "DeckyStore", body: ok ? "已复制运行库修复诊断 JSON" : "复制失败（系统不支持剪贴板）" });
          })();
        }}
      />,
    );
  }, [runtimeRepairItems, runtimeRepairState]);

  const runtimeRepairBusy = saving || loadingRuntimeRepairWizard || startingRuntimeRepair || runtimeRepairState.running;

  const tabs = useMemo(
    () => [
      {
        id: "paths",
        title: "基础",
        content: (
          <>
            <PanelSection title="下载目录">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{settings.download_dir || "未设置"}</div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%" }}>
                  <div ref={setSettingsActionButtonRef("download-dir-pick")} style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onPickDownloadDir}
                      disabled={saving}
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("download-dir", 0, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      选择下载目录
                    </ButtonItem>
                  </div>
                  <div ref={setSettingsActionButtonRef("download-dir-media")} style={{ flex: "0 0 auto" }}>
                    <DialogButton
                      onClick={onUseDownloadDirFromMedia}
                      onOKButton={onUseDownloadDirFromMedia}
                      disabled={saving || checkingMediaMounts}
                      style={{ minWidth: "86px", minHeight: "46px" }}
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("download-dir", 1, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      {checkingMediaMounts ? "检测中..." : "内存卡"}
                    </DialogButton>
                  </div>
                </div>
              </PanelSectionRow>
            </PanelSection>
            <PanelSection title="安装目录">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{settings.install_dir || "未设置"}</div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%" }}>
                  <div ref={setSettingsActionButtonRef("install-dir-pick")} style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onPickInstallDir}
                      disabled={saving}
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("install-dir", 0, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      选择安装目录
                    </ButtonItem>
                  </div>
                  <div ref={setSettingsActionButtonRef("install-dir-media")} style={{ flex: "0 0 auto" }}>
                    <DialogButton
                      onClick={onUseInstallDirFromMedia}
                      onOKButton={onUseInstallDirFromMedia}
                      disabled={saving || checkingMediaMounts}
                      style={{ minWidth: "86px", minHeight: "46px" }}
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("install-dir", 1, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      {checkingMediaMounts ? "检测中..." : "内存卡"}
                    </DialogButton>
                  </div>
                </div>
              </PanelSectionRow>
            </PanelSection>

            <PanelSection title="安装行为">
              <PanelSectionRow>
                <div ref={setSettingsActionTargetRef("auto-delete-package")}>
                  <ToggleField
                    label="安装后自动删除压缩包"
                    description="仅在自动安装成功后生效"
                    checked={Boolean(settings.auto_delete_package)}
                    onChange={(value: boolean) => savePatch({ auto_delete_package: value })}
                    disabled={saving}
                  />
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <ToggleField
                  label="下载/安装完成后自动休眠"
                  description="仅用于息屏下载模式；全部下载与安装任务结束后自动让 Steam Deck 休眠"
                  checked={Boolean(settings.screen_off_download_auto_suspend)}
                  onChange={(value: boolean) =>
                    void savePatch(
                      { screen_off_download_auto_suspend: value },
                      value ? "已开启下载完成自动休眠" : "已关闭下载完成自动休眠",
                    )
                  }
                  disabled={saving}
                />
              </PanelSectionRow>
            </PanelSection>

          </>
        ),
      },
      {
        id: "runtime",
        title: "运行",
        content: (
          <>
            <PanelSection title="库主页">
              <PanelSectionRow>
                <ToggleField
                  label="显示时长"
                  description="在 Steam 库主页显示：已玩时长 / 主线时长 / 总时长"
                  checked={Boolean(settings.show_playtime_widget)}
                  onChange={(value: boolean) => savePatch({ show_playtime_widget: value })}
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ToggleField
                  label="显示 DeckyStore 游戏库入口"
                  description="关闭后，Steam 按钮菜单中不显示 DeckyStore 游戏库，只能通过主页的“游戏列表”进入"
                  checked={Boolean(settings.show_freedeck_library_entry)}
                  onChange={(value: boolean) =>
                    savePatch(
                      { show_freedeck_library_entry: value },
                      value ? "已显示 Steam 菜单中的 DeckyStore 游戏库入口" : "已隐藏 Steam 菜单中的 DeckyStore 游戏库入口",
                    )
                  }
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem
                  layout="below"
                  onClick={onReimportMissingSteamGames}
                  disabled={saving || reimportingMissingSteamGames}
                >
                  {reimportingMissingSteamGames ? "重新导入中..." : "重新导入游戏"}
                </ButtonItem>
              </PanelSectionRow>
            </PanelSection>

            <PanelSection title="VC++ 修复">
              <PanelSectionRow>
                <ButtonItem layout="below" onClick={onOpenRuntimeRepairWizard} disabled={runtimeRepairBusy}>
                  {loadingRuntimeRepairWizard ? "读取候选中..." : startingRuntimeRepair ? "启动中..." : runtimeRepairState.running ? "修复进行中..." : "VC++ 修复"}
                </ButtonItem>
              </PanelSectionRow>
              {runtimeRepairState.running ? (
                <>
                  <PanelSectionRow>
                    <div style={{ width: "100%", display: "grid", gap: "8px" }}>
                      <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{runtimeRepairSummaryText}</div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          fontSize: "11px",
                          lineHeight: 1.45,
                          opacity: 0.88,
                        }}
                      >
                        <span>{runtimeRepairStageText(runtimeRepairState.stage)}</span>
                        <span>{`${runtimeRepairProgressValue.toFixed(1)}%`}</span>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "8px",
                          borderRadius: "999px",
                          background: "rgba(255,255,255,0.12)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${runtimeRepairProgressValue.toFixed(1)}%`,
                            height: "100%",
                            borderRadius: "999px",
                            background: "linear-gradient(90deg, #4f9cff 0%, #6ed0ff 100%)",
                            transition: "width 220ms ease",
                          }}
                        />
                      </div>
                      <div style={{ fontSize: "11px", lineHeight: 1.45, opacity: 0.88 }}>{runtimeRepairStatusLine}</div>
                    </div>
                  </PanelSectionRow>
                  <PanelSectionRow>
                    <ButtonItem layout="below" onClick={showRuntimeRepairDetails} disabled={runtimeRepairItems.length <= 0}>
                      查看修复明细
                    </ButtonItem>
                  </PanelSectionRow>
                </>
              ) : null}
            </PanelSection>

            <PanelSection title="启动项">
              <PanelSectionRow>
                <ToggleField
                  label="复古模拟器 CRT 滤镜"
                  description="影响 Switch / PS1 / PS2 / PS3 / PSP / 3DS / GBA / NDS / MD / FC 导入到 Steam 的快捷方式；关闭后新导入不再套用 CRT，旧 wrapper 启动时也会自动跳过滤镜"
                  checked={Boolean(settings.emulator_crt_enabled)}
                  onChange={(value: boolean) => saveEmulatorCrtSetting(value)}
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ToggleField
                  label="自动添加小黄鸭（LSFG）"
                  checked={Boolean(settings.lsfg_enabled)}
                  onChange={(value: boolean) => savePatch({ lsfg_enabled: value })}
                  disabled={saving}
                />
              </PanelSectionRow>
            </PanelSection>
          </>
        ),
      },
	      {
	        id: "emulator",
	        title: "模拟器",
	        content: renderEmulatorManagerSection(),
	      },
	      {
	        id: "download",
	        title: "下载",
	        content: (
	          <>
            <PanelSection title="下载参数">
              <PanelSectionRow>
                <ToggleField
                  label="极速模式（32 连接）"
                  description="提高单服务器连接数上限，并在大文件下载时至少使用 32 分片。可能更容易触发限速/临时错误。"
                  checked={Boolean(settings.aria2_fast_mode)}
                  onChange={(value: boolean) => savePatch({ aria2_fast_mode: value }, value ? "已开启极速模式" : "已关闭极速模式")}
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ToggleField
                  label="强制 IPv4（禁用 IPv6）"
                  description="当部分网络 IPv6 线路下载异常/极慢时可尝试开启。关闭后将允许 IPv6。"
                  checked={Boolean(settings.force_ipv4)}
                  onChange={(value: boolean) => savePatch({ force_ipv4: value }, value ? "已启用强制 IPv4" : "已关闭强制 IPv4")}
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ToggleField
                  label="自动切线路/重取直链"
                  description="下载持续低速时自动刷新直链并尝试切换线路（带冷却与次数上限）"
                  checked={Boolean(settings.auto_switch_line)}
                  onChange={(value: boolean) =>
                    savePatch({ auto_switch_line: value }, value ? "已开启自动切线路" : "已关闭自动切线路")
                  }
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <SliderField
                  label="aria2 分片数"
                  description="建议 8~32，范围 1~64（极速模式会对大文件强制至少 32）"
                  value={Math.max(1, Math.min(64, Number(splitDraft || 16)))}
                  min={1}
                  max={64}
                  step={1}
                  showValue
                  editableValue
                  onChange={(value: number) => setSplitDraft(Math.max(1, Math.min(64, Number(value || 1))))}
                  disabled={saving}
                />
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem layout="below" onClick={onSaveSplit} disabled={saving}>
                  保存下载参数
                </ButtonItem>
              </PanelSectionRow>
            </PanelSection>

            <PanelSection title="游戏列表">
              <PanelSectionRow>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    width: "100%",
                  }}
                >
                  <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{`当前列表日期：${catalogDate || "未知"}`}</div>
                  <DialogButton onClick={onUpdateCatalog} disabled={saving || updatingCatalog}>
                    {updatingCatalog ? "更新中..." : "检查更新"}
                  </DialogButton>
                </div>
              </PanelSectionRow>
              {catalogCsvPath && (
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", opacity: 0.78, lineHeight: 1.4, wordBreak: "break-all" }}>
                    {`CSV：${catalogCsvPath}`}
                  </div>
                </PanelSectionRow>
              )}
            </PanelSection>

            <PanelSection title="插件更新">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{pluginReleaseSummaryText}</div>
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem
                  layout="below"
                  onClick={onCheckPluginReleaseUpdate}
                  disabled={saving || checkingPluginRelease || pluginReleaseState.running}
                >
                  {checkingPluginRelease
                    ? "检查中..."
                    : pluginReleaseState.running
                      ? "更新中..."
                      : "检查并更新插件"}
                </ButtonItem>
              </PanelSectionRow>
              {(pluginReleaseState.running ||
                pluginReleaseState.stage === "ready" ||
                pluginReleaseState.stage === "completed" ||
                pluginReleaseState.stage === "error") && (
                <>
                  <PanelSectionRow>
                    <div style={{ width: "100%" }}>
                      <ProgressBarWithInfo
                        nProgress={clampProgress(pluginReleaseState.progress)}
                        sOperationText={pluginReleaseStatusLine}
                        sTimeRemaining={`${clampProgress(pluginReleaseState.progress).toFixed(1)}%`}
                        focusable={false}
                      />
                    </div>
                  </PanelSectionRow>
                  <PanelSectionRow>
                    <div style={{ fontSize: "11px", lineHeight: 1.45, opacity: 0.78, wordBreak: "break-all" }}>
                      {pluginReleaseState.message || "未检查"}
                    </div>
                  </PanelSectionRow>
                </>
              )}
            </PanelSection>
          </>
        ),
      },
      {
        id: "account",
        title: "账号",
        content: (
          <>
            <PanelSection title="天翼云账号">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.5 }}>
                  {login.logged_in
                    ? `当前已登录：${login.user_account || "未知账号"}`
                    : "当前未登录"}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem
                  layout="below"
                  onClick={onClearLogin}
                  disabled={clearingLogin || saving || !login.logged_in}
                >
                  {clearingLogin ? "注销中..." : "注销天翼云账号"}
                </ButtonItem>
              </PanelSectionRow>
            </PanelSection>
            <PanelSection title="腾讯文档账号">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.55, opacity: 0.92 }}>
                  {qqdocsLogin.logged_in
                    ? "当前已检测到腾讯文档网页登录态"
                    : qqdocsLogin.message || "当前未检测到腾讯文档网页登录态"}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.76 }}>
                  腾讯文档相关能力会复用 Steam 或系统浏览器中的 docs.qq.com 登录 Cookie，不需要在 Freedeck 单独保存账号密码。
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem layout="below" onClick={onOpenQqdocsLogin} disabled={saving || checkingQqdocsLogin}>
                  {checkingQqdocsLogin ? "登录检测中..." : "登录腾讯文档"}
                </ButtonItem>
              </PanelSectionRow>
            </PanelSection>
            {/*
            <PanelSection title="夸克网盘">
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.55, opacity: 0.92 }}>
                  {quarkLogin.logged_in
                    ? `当前已登录：${quarkLogin.user_account || "夸克账号"}`
                    : quarkLogin.message || "当前未登录夸克网盘"}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.76 }}>
                  当前版本使用“浏览器登录 + 手动粘贴 Cookie”方式接入夸克。先打开夸克网页完成登录，再把完整 Cookie 粘贴回来保存。
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                  <div style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem layout="below" onClick={onOpenQuarkLogin} disabled={saving || savingQuarkCookie}>
                      登录夸克网盘
                    </ButtonItem>
                  </div>
                  <div style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem layout="below" onClick={onEditQuarkCookie} disabled={saving || savingQuarkCookie}>
                      输入 Cookie
                    </ButtonItem>
                  </div>
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "11px", lineHeight: 1.45, opacity: 0.74 }}>
                  {quarkCookieDraft
                    ? `已输入夸克 Cookie：${Math.max(0, quarkCookieDraft.length)} 字符`
                    : "浏览器登录完成后，把 Cookie 粘贴回来，再点“保存 Cookie”。"}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                  <div style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onSaveQuarkCookie}
                      disabled={saving || savingQuarkCookie}
                    >
                      {savingQuarkCookie ? "保存中..." : "保存 Cookie"}
                    </ButtonItem>
                  </div>
                  <div style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onClearQuarkLogin}
                      disabled={saving || clearingQuarkLogin || !quarkLogin.logged_in}
                    >
                      {clearingQuarkLogin ? "注销中..." : "注销夸克网盘"}
                    </ButtonItem>
                  </div>
                </div>
              </PanelSectionRow>
            </PanelSection>
            */}
            {BAIDU_OPENAPI_UI_ENABLED || BAIDU_COMPAT_UI_ENABLED ? (
              <PanelSection title="百度网盘">
                <BaiduApplication onSaved={refreshSettings} />
                {(() => {
                  const baiduAnyLoggedIn =
                    (BAIDU_OPENAPI_UI_ENABLED && Boolean(baiduOpenapiLogin.logged_in)) ||
                    (BAIDU_COMPAT_UI_ENABLED && Boolean(baiduLogin.logged_in));
                  const baiduBusy = saving || startingBaiduCapture || clearingBaiduLogin || clearingBaiduOpenapiLogin;
                  const baiduPrimaryLabel =
                    clearingBaiduLogin || clearingBaiduOpenapiLogin
                      ? "注销中..."
                      : startingBaiduCapture
                        ? "登录中..."
                        : baiduAnyLoggedIn
                          ? "注销百度网盘"
                          : "登录百度网盘";
                  return (
                    <>
                <PanelSectionRow>
                  <div style={{ fontSize: "12px", lineHeight: 1.55, opacity: 0.92 }}>
                    {BAIDU_OPENAPI_UI_ENABLED
                      ? (baiduOpenapiLogin.logged_in
                          ? `官方下载通道：${baiduOpenapiLogin.user_account || baiduOpenapiLogin.uid || "已授权"}`
                          : baiduOpenapiLogin.message || "官方下载通道未授权")
                      : "官方下载通道未启用"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "12px", lineHeight: 1.55, opacity: 0.9 }}>
                    {BAIDU_COMPAT_UI_ENABLED
                      ? (baiduLogin.logged_in
                          ? `兼容分享通道：${baiduLogin.user_account || "已检测到网页 Cookie"}`
                          : baiduLogin.message || "兼容分享通道未登录")
                      : "兼容分享通道未启用"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.76 }}>
                    “登录百度网盘”会优先打开官方授权页，同时启动兼容网页登录态检测。新链路优先走官方授权，旧版分享解析继续复用网页登录态。
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={baiduAnyLoggedIn ? onClearUnifiedBaiduLogin : onBaiduLogin}
                        disabled={baiduBusy}
                      >
                        {baiduPrimaryLabel}
                      </ButtonItem>
                    </div>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onInputAndExchangeBaiduOpenapiCode}
                        disabled={!BAIDU_OPENAPI_UI_ENABLED || saving || exchangingBaiduOpenapiCode}
                      >
                        {exchangingBaiduOpenapiCode ? "授权中..." : "输入授权码并授权"}
                      </ButtonItem>
                    </div>
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.45, opacity: 0.74 }}>
                    {baiduOpenapiAuthCodeDraft
                    ? `已输入百度网盘授权码：${Math.max(0, baiduOpenapiAuthCodeDraft.length)} 字符`
                      : "登录百度网盘后，浏览器完成官方授权，再把返回的 code 输入回来即可。"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.78 }}>
                    {BAIDU_OPENAPI_UI_ENABLED && baiduOpenapiLogin.expires_at && Number(baiduOpenapiLogin.expires_at) > 0
                      ? `Token 到期时间：${new Date(Number(baiduOpenapiLogin.expires_at) * 1000).toLocaleString()}`
                      : "当前未获得有效官方下载 token"}
                  </div>
                </PanelSectionRow>
                    </>
                  );
                })()}
              </PanelSection>
            ) : null}
            {BAIDU_ALIST_EXPERIMENT_UI_ENABLED ? (
              <PanelSection title="百度网盘 AList 实验">
                <PanelSectionRow>
                  <div style={{ fontSize: "12px", lineHeight: 1.55, opacity: 0.92 }}>
                    {baiduAlistAuthLogin.logged_in
                      ? `AList 专用授权已就绪：${baiduAlistAuthLogin.user_account || baiduAlistAuthLogin.uid || "百度网盘"}`
                      : baiduAlistAuthLogin.message || "AList 专用授权未完成"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.78 }}>
                    这里使用 AList 默认百度应用授权，和旧的 Freedeck 百度官方授权是两套独立状态。AList 实验链路只会使用这套专用授权。
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.74 }}>
                    当前链路已尽量对齐 AList 的 `crack` 行为，优先只使用 AList 专用授权 token 调 `api/filemetas + origin=dlna`。
                    网页登录态现在只作为兼容兜底，不再是硬性前置条件。
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onBaiduLogin}
                        disabled={saving || startingBaiduCapture}
                      >
                        {startingBaiduCapture ? "登录检测中..." : "登录百度网盘"}
                      </ButtonItem>
                    </div>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onClearBaiduLogin}
                        disabled={saving || clearingBaiduLogin || !baiduLogin.logged_in}
                      >
                        {clearingBaiduLogin ? "注销中..." : "注销百度网盘"}
                      </ButtonItem>
                    </div>
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.45, opacity: 0.74 }}>
                    {baiduOpenapiAuthCodeDraft
                      ? `已输入 AList 授权码：${Math.max(0, baiduOpenapiAuthCodeDraft.length)} 字符`
                      : "先打开 AList 授权页，在浏览器完成授权后，把返回的 code 粘贴回来。"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onOpenBaiduAlistAuthorize}
                        disabled={false}
                      >
                        获取 AList 授权页
                      </ButtonItem>
                    </div>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onEditBaiduOpenapiAuthCode}
                        disabled={false}
                      >
                        输入授权码
                      </ButtonItem>
                    </div>
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onExchangeBaiduAlistCode}
                        disabled={saving || exchangingBaiduOpenapiCode}
                      >
                        {exchangingBaiduOpenapiCode ? "换取中..." : "换取 AList Token"}
                      </ButtonItem>
                    </div>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onClearBaiduAlistAuth}
                        disabled={saving || clearingBaiduOpenapiLogin}
                      >
                        {clearingBaiduOpenapiLogin ? "清理中..." : "清理 AList 授权"}
                      </ButtonItem>
                    </div>
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.74 }}>
                    {baiduAlistAuthLogin.expires_at && Number(baiduAlistAuthLogin.expires_at) > 0
                      ? `AList Token 到期时间：${new Date(Number(baiduAlistAuthLogin.expires_at) * 1000).toLocaleString()}`
                      : "当前还没有可用的 AList Token"}
                  </div>
                </PanelSectionRow>
                <PanelSectionRow>
                  <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onBenchmarkBaiduAlistSpeedTest}
                        disabled={saving || benchmarkingBaiduAlistSpeedTest || !baiduAlistAuthLogin.logged_in}
                      >
                        {benchmarkingBaiduAlistSpeedTest ? "测速中..." : "AList 实验测速"}
                      </ButtonItem>
                    </div>
                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                      <ButtonItem
                        layout="below"
                        onClick={onStartBaiduAlistSpeedTest}
                        disabled={saving || startingBaiduAlistSpeedTest || !baiduAlistAuthLogin.logged_in}
                      >
                        {startingBaiduAlistSpeedTest ? "任务创建中..." : "AList 实验下载"}
                      </ButtonItem>
                    </div>
                  </div>
                </PanelSectionRow>
              </PanelSection>
            ) : null}
          </>
        ),
      },
      {
        id: "cloud-save",
        title: "云存档",
        content: (
          <>
            <PanelSection title="云存档">
              <PanelSectionRow>
                <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                  <div ref={setSettingsActionButtonRef("cloud-save-upload")} style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onStartCloudSaveUpload}
                      disabled={
                        saving
                        || clearingLogin
                        || startingCloudSaveUpload
                        || !cloudSaveUploadLoginReady
                        || cloudSaveUploadState.running
                      }
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("cloud-save", 0, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      {startingCloudSaveUpload
                        ? "启动中..."
                        : cloudSaveUploadState.running
                          ? "上传进行中..."
                          : "上传云存档"}
                    </ButtonItem>
                  </div>
                  <div ref={setSettingsActionButtonRef("cloud-save-restore")} style={{ flex: "1 1 0", minWidth: 0 }}>
                    <ButtonItem
                      layout="below"
                      onClick={onOpenCloudSaveRestoreModal}
                      disabled={saving || clearingLogin || !login.logged_in}
                      {...({
                        onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                          const handled = onSettingsActionRowDirection("cloud-save", 1, Number(event?.detail?.button || 0));
                          if (!handled) return;
                          event?.preventDefault?.();
                          event?.stopPropagation?.();
                        },
                      } as Record<string, unknown>)}
                    >
                      下载云存档
                    </ButtonItem>
                  </div>
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div ref={setSettingsActionButtonRef("cloud-save-backup-local")} style={{ width: "100%" }}>
                  <ButtonItem
                    layout="below"
                    onClick={onOpenLocalSaveBackupModal}
                    disabled={saving || clearingLogin}
                    {...({
                      onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                        const handled = onSettingsActionRowDirection("cloud-save-backup", 0, Number(event?.detail?.button || 0));
                        if (!handled) return;
                        event?.preventDefault?.();
                        event?.stopPropagation?.();
                      },
                    } as Record<string, unknown>)}
                  >
                    本地存档备份
                  </ButtonItem>
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div ref={setSettingsActionButtonRef("cloud-save-import-local")} style={{ width: "100%" }}>
                  <ButtonItem
                    layout="below"
                    onClick={onOpenLocalSaveImportModal}
                    disabled={saving || clearingLogin}
                    {...({
                      onGamepadDirection: (event: CustomEvent<{ button?: number }>) => {
                        const handled = onSettingsActionRowDirection("cloud-save-import", 0, Number(event?.detail?.button || 0));
                        if (!handled) return;
                        event?.preventDefault?.();
                        event?.stopPropagation?.();
                      },
                    } as Record<string, unknown>)}
                  >
                    导入本地存档
                  </ButtonItem>
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div ref={setSettingsActionTargetRef("cloud-save-provider")}>
                  <ToggleField
                    label="默认使用百度网盘云存档"
                    description="开启后，云存档上传默认走百度网盘 OpenAPI；关闭后继续使用天翼云盘。"
                    checked={Boolean(settings.cloud_save_prefer_baidu_openapi)}
                    disabled={saving || clearingLogin}
                    onChange={(value: boolean) =>
                      void savePatch(
                        { cloud_save_prefer_baidu_openapi: value },
                        value ? "云存档默认网盘已切换为百度网盘 OpenAPI" : "云存档默认网盘已切换为天翼云盘",
                      )
                    }
                  />
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div ref={setSettingsActionTargetRef("cloud-save-auto-upload")}>
                  <ToggleField
                    label="自动上传云存档"
                    description="开启后，每次结束游戏时自动上传当前游戏存档"
                    checked={Boolean(settings.cloud_save_auto_upload)}
                    disabled={saving || clearingLogin}
                    onChange={(value: boolean) =>
                      void savePatch(
                        { cloud_save_auto_upload: value },
                        value ? "已开启自动上传云存档" : "已关闭自动上传云存档",
                      )
                    }
                  />
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "12px", lineHeight: 1.5 }}>{cloudSaveSummaryText}</div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.88 }}>
                  {`${cloudSaveUploadState.message || "未开始"} | ${clampProgress(cloudSaveUploadState.progress).toFixed(1)}%`}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <div style={{ fontSize: "11px", lineHeight: 1.5, opacity: 0.72 }}>
                  {`当前默认上传网盘：${cloudSaveUploadProviderLabel}。下载与恢复流程暂时仍使用天翼云盘弹窗。`}
                </div>
              </PanelSectionRow>
              <PanelSectionRow>
                <ButtonItem layout="below" onClick={showCloudSaveUploadDetails} disabled={cloudSaveUploadItems.length <= 0}>
                  查看上传明细（跳过/失败原因）
                </ButtonItem>
              </PanelSectionRow>
            </PanelSection>
          </>
        ),
      },
    ],
    [
      clearingLogin,
      checkingQqdocsLogin,
      login.logged_in,
      login.user_account,
      quarkLogin.logged_in,
      quarkLogin.message,
      quarkLogin.user_account,
      onPickDownloadDir,
      onPickInstallDir,
      onUseDownloadDirFromMedia,
      onUseInstallDirFromMedia,
      onSettingsActionRowDirection,
      onClearLogin,
      onOpenQqdocsLogin,
      onOpenQuarkLogin,
      onEditQuarkCookie,
      onSaveQuarkCookie,
      onClearQuarkLogin,
      onOpenCloudSaveRestoreModal,
      onOpenLocalSaveBackupModal,
      onOpenLocalSaveImportModal,
      onCheckPluginReleaseUpdate,
      onReimportMissingSteamGames,
      onOpenRuntimeRepairWizard,
      onStartCloudSaveUpload,
      onSaveSplit,
      saveEmulatorCrtSetting,
      savePatch,
      saving,
      checkingMediaMounts,
      downloadingSwitchEmulator,
      downloadingPs1Emulator,
      downloadingPs2Emulator,
      downloadingPs3Emulator,
      downloadingPspEmulator,
      downloading3dsEmulator,
      downloadingFcEmulator,
      downloadingMdEmulator,
      downloadingGbaEmulator,
      downloadingNdsEmulator,
      uninstallingEmulatorId,
      onDownloadSwitchEmulator,
      onDownloadPs1Emulator,
      onDownloadPs2Emulator,
      onDownloadPs3Emulator,
      onDownloadPspEmulator,
      onDownload3dsEmulator,
      onDownloadFcEmulator,
      onDownloadMdEmulator,
      onDownloadGbaEmulator,
      onDownloadNdsEmulator,
      onUninstallManagedEmulator,
      pluginReleaseSummaryText,
      pluginReleaseStatusLine,
      checkingPluginRelease,
      pluginReleaseState.message,
      pluginReleaseState.progress,
      pluginReleaseState.running,
      pluginReleaseState.stage,
      cloudSaveSummaryText,
      cloudSaveUploadItems.length,
      showCloudSaveUploadDetails,
      cloudSaveUploadState.message,
      cloudSaveUploadState.progress,
      cloudSaveUploadState.running,
      startingCloudSaveUpload,
      loadingRuntimeRepairWizard,
      reimportingMissingSteamGames,
      runtimeRepairBusy,
      runtimeRepairItems.length,
      runtimeRepairProgressValue,
      runtimeRepairState.last_result.failed_steps,
      runtimeRepairState.running,
      runtimeRepairState.stage,
      runtimeRepairSummaryText,
      runtimeRepairStatusLine,
      showRuntimeRepairDetails,
      startingRuntimeRepair,
      quarkCookieDraft,
      savingQuarkCookie,
      clearingQuarkLogin,
      alistBaseUrlDraft,
      alistTokenDraft,
      alistRemotePathDraft,
      benchmarkingAlistBackend,
      startingAlistBackendDownload,
      onEditAlistBaseUrl,
      onEditAlistToken,
      onEditAlistRemotePath,
      onSaveAlistBackendConfig,
      onBenchmarkAlistBackend,
      onStartAlistBackendDownload,
      settings.auto_delete_package,
      settings.alist_base_url,
      settings.alist_token,
      settings.alist_remote_path,
      settings.aria2_fast_mode,
      settings.auto_switch_line,
      settings.cloud_save_auto_upload,
      settings.cloud_save_prefer_baidu_openapi,
      settings.emulator_crt_enabled,
      settings.lsfg_enabled,
      settings.screen_off_download_auto_suspend,
      settings.show_playtime_widget,
      settings.page_size,
      settings.download_dir,
      settings.install_dir,
      setSettingsActionButtonRef,
      setSettingsActionTargetRef,
      qqdocsLogin.logged_in,
      qqdocsLogin.message,
      baiduOpenapiLogin.logged_in,
      cloudSaveUploadLoginReady,
      cloudSaveUploadProviderLabel,
      switchEmulatorStatus.installed,
      switchEmulatorStatus.loaded,
      ps1EmulatorStatus.installed,
      ps1EmulatorStatus.loaded,
      ps2EmulatorStatus.installed,
      ps2EmulatorStatus.loaded,
      ps3EmulatorStatus.installed,
      ps3EmulatorStatus.loaded,
      pspEmulatorStatus.installed,
      pspEmulatorStatus.loaded,
      threedsEmulatorStatus.installed,
      threedsEmulatorStatus.loaded,
      fcEmulatorStatus.installed,
      fcEmulatorStatus.loaded,
      mdEmulatorStatus.installed,
      mdEmulatorStatus.loaded,
      gbaEmulatorStatus.installed,
      gbaEmulatorStatus.loaded,
      ndsEmulatorStatus.installed,
      ndsEmulatorStatus.loaded,
      refreshSwitchEmulatorStatus,
      refreshPs1EmulatorStatus,
      refreshPs2EmulatorStatus,
      refreshPs3EmulatorStatus,
      refreshPspEmulatorStatus,
      refresh3dsEmulatorStatus,
      refreshFcEmulatorStatus,
      refreshMdEmulatorStatus,
      refreshGbaEmulatorStatus,
      refreshNdsEmulatorStatus,
      splitDraft,
      catalogDate,
      catalogCsvPath,
      onUpdateCatalog,
      updatingCatalog,
    ],
  );
  const onShowSettingsTab = useCallback(
    (tabId: string) => {
      focusDeckyTabRow(settingsContainerRef.current, tabs);
      setActiveTab(tabId);
      window.requestAnimationFrame(() => {
        resetDeckyTabRowScroll(settingsContainerRef.current);
        focusDeckyTabRow(settingsContainerRef.current, tabs, tabId);
      });
    },
    [tabs],
  );
  if (loading) {
    return (
      <PanelSection title="多网盘设置">
        <PanelSectionRow>
          <FreedeckLoadingIndicator text="加载中..." size={60} minHeight={120} padding="8px 0" />
        </PanelSectionRow>
      </PanelSection>
    );
  }

  return (
    <div
      ref={settingsContainerRef}
      className="freedeck-settings-root"
      style={{
        paddingTop: 48,
        paddingBottom: 24,
        minHeight: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
      }}
    >
      <style>{tabStabilityCss}</style>
      <Tabs tabs={tabs} activeTab={activeTab} onShowTab={onShowSettingsTab} autoFocusContents={false} />
    </div>
  );
}

type HomePanelContextValue = {
  loginStatusText: string;
  visibleTasks: TaskItem[];
  pendingSteamRestartTasks: TaskItem[];
  screenOffDownload: ScreenOffDownloadState;
  pausingTaskId: string;
  cancelingTaskId: string;
  importingSteamTaskId: string;
  openingLogin: boolean;
  openingLibrary: boolean;
  openingScreenOffDownload: boolean;
  loggedIn: boolean;
  onLogin: () => void | Promise<void>;
  onOpenLibrary: () => void | Promise<void>;
  onOpenFaq: () => void;
  onOpenSettings: () => void;
  onOpenScreenOffDownload: () => void | Promise<void>;
  onOpenRestartSteamForCompletedTasks: () => void;
  performPauseToggleTask: (task: TaskItem) => void | Promise<void>;
  performCancelTask: (task: TaskItem) => void;
  openExeSelectionForTask: (task: TaskItem) => void;
  installedTotal: number;
  sortedInstalledGames: InstalledGameItem[];
  previewCoverMap: Record<string, CatalogCoverData>;
  uninstallingKey: string;
  onUninstallInstalledGame: (item: InstalledGameItem) => void;
};

const HomePanelContext = createContext<HomePanelContextValue | null>(null);
const HOME_PANEL_TABS_META: ReadonlyArray<{ id: string; title: string }> = [
  { id: "actions", title: "快捷操作" },
  { id: "preview", title: "游戏预览" },
  { id: "about", title: "关于" },
];
const HOME_LOGIN_NOTICE_TEXT =
  "本软件仅限研发测试，禁止商业获利。资源源自互联网，仅用于功能测试。请在使用后 24 小时内删除。";
const HOME_PANEL_PREVIEW_CSS = `
  .freedeck-home-root {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: calc(100vh - 96px);
    min-height: calc(100vh - 96px);
    box-sizing: border-box;
    overflow: hidden;
  }
  .freedeck-home-root [class*="GamepadTabbedPage"] {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }
  .freedeck-home-root [class*="TabContentsScroll"] {
    flex: 1 1 auto !important;
    min-height: 0 !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    padding: 44px 0 0 !important;
  }
  .freedeck-home-root [class*="TabContents"] {
    flex: 1 1 auto;
    min-height: 100% !important;
  }
  .freedeck-home-root .freedeck-home-tab-pane {
    width: 100%;
    min-height: 100%;
    display: flex;
    flex-direction: column;
  }
  .freedeck-home-root .freedeck-home-preview-inner {
    width: 100%;
    margin-left: 0;
    min-height: 100%;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
  }
  ${HOME_PREVIEW_PANEL_SECTION_SELECTOR} {
    min-height: 100%;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
  }
  ${HOME_PREVIEW_PANEL_SECTION_ROW_SELECTOR} {
    flex: 0 0 auto;
  }
  .freedeck-home-root .freedeck-home-preview-fill-row {
    flex: 1 1 auto;
    width: 100%;
    min-height: 0;
    box-sizing: border-box;
  }
  .freedeck-home-root .freedeck-home-preview-fill-row > div {
    width: 100%;
    min-height: 100%;
  }
  .freedeck-home-root .freedeck-home-preview-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .freedeck-home-root .freedeck-home-preview-cover {
    width: 52px;
    min-width: 52px;
    height: 78px;
    border-radius: 10px;
    overflow: hidden;
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.08);
    flex: 0 0 auto;
  }
  .freedeck-home-root .freedeck-home-preview-action {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .freedeck-home-root .freedeck-home-preview-uninstall {
    flex: 0 0 32px !important;
    width: 32px !important;
    min-width: 32px !important;
    max-width: 32px !important;
    height: 32px !important;
    min-height: 32px !important;
    max-height: 32px !important;
    min-inline-size: 32px !important;
    padding: 0 !important;
    border-radius: 10px !important;
    border: 1px solid rgba(255, 255, 255, 0.18) !important;
    background: rgba(255, 106, 106, 0.14) !important;
    color: #ffe8e8 !important;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
  }
  .freedeck-home-root .freedeck-home-preview-action:focus-within .freedeck-home-preview-uninstall {
    background: rgba(255, 106, 106, 0.28) !important;
    border-color: rgba(255, 255, 255, 0.42) !important;
    box-shadow: 0 0 0 2px rgba(255,255,255,0.14);
    transform: scale(1.04);
  }
  .freedeck-home-root .freedeck-home-preview-uninstall svg {
    width: 12px;
    height: 12px;
  }
  .freedeck-home-root .freedeck-home-about-qr-focusable {
    width: 100%;
    display: block;
  }
  .freedeck-home-root .freedeck-home-about-qr-card {
    width: auto;
    display: grid;
    gap: 8px;
    justify-items: center;
    text-align: center;
    padding: 0;
    border: 0;
    background: transparent;
    transition: transform 140ms ease;
    box-sizing: border-box;
  }
  .freedeck-home-root .freedeck-home-about-qr-focusable:focus-within .freedeck-home-about-qr-card {
    transform: translateY(-1px);
  }
  .freedeck-home-root .freedeck-home-about-qr-title {
    font-size: 13px;
    line-height: 1.5;
    font-weight: 700;
    color: #f4f7fb;
    text-shadow: 0 1px 2px rgba(0,0,0,0.32);
  }
  .freedeck-home-root .freedeck-home-about-qr-frame {
    width: min(100%, 110px);
    aspect-ratio: 1 / 1;
    border-radius: 0;
    padding: 0;
    background: transparent;
    box-shadow: none;
    box-sizing: border-box;
  }
  .freedeck-home-root .freedeck-home-about-qr-image {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: contain;
    border-radius: 8px;
    background: transparent;
    transition: box-shadow 140ms ease, transform 140ms ease;
  }
  .freedeck-home-root .freedeck-home-about-qr-focusable:focus-within .freedeck-home-about-qr-image {
    box-shadow: 0 0 0 2px rgba(255,255,255,0.18);
    transform: scale(1.02);
  }
  .freedeck-home-root .freedeck-home-login-notice {
    position: relative;
    width: 100%;
    overflow: hidden;
    white-space: nowrap;
    border-radius: 10px;
    padding: 8px 0;
    background: transparent;
    border: 0;
    box-sizing: border-box;
  }
  .freedeck-home-root .freedeck-home-login-notice-track {
    display: inline-flex;
    width: max-content;
    min-width: 100%;
    animation: freedeck-login-notice-marquee 24s linear infinite;
    will-change: transform;
  }
  .freedeck-home-root .freedeck-home-login-notice-text {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    padding-right: 56px;
    font-size: 11px;
    line-height: 1.45;
    color: rgba(255, 243, 214, 0.96);
  }
  @keyframes freedeck-login-notice-marquee {
    0% {
      transform: translate3d(0, 0, 0);
    }
    100% {
      transform: translate3d(-50%, 0, 0);
    }
  }
`;

function useHomePanelContext(): HomePanelContextValue {
  const context = useContext(HomePanelContext);
  if (!context) {
    throw new Error("HomePanelContext is unavailable");
  }
  return context;
}

const HomeActionsTabContent = memo(function HomeActionsTabContent() {
  const {
    pausingTaskId,
    cancelingTaskId,
    importingSteamTaskId,
    loggedIn,
    loginStatusText,
    onLogin,
    onOpenLibrary,
    onOpenFaq,
    onOpenSettings,
    onOpenScreenOffDownload,
    performPauseToggleTask,
    openExeSelectionForTask,
    openingLibrary,
    openingLogin,
    openingScreenOffDownload,
    performCancelTask,
    visibleTasks,
  } = useHomePanelContext();

  return (
    <div className="freedeck-home-tab-pane">
      <PanelSection>
        <PanelSectionRow>
          <div
            style={{
              width: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={loginStatusText}
          >
            {loginStatusText}
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div className="freedeck-home-login-notice" aria-label={HOME_LOGIN_NOTICE_TEXT} title={HOME_LOGIN_NOTICE_TEXT}>
            <div className="freedeck-home-login-notice-track">
              <span className="freedeck-home-login-notice-text">{HOME_LOGIN_NOTICE_TEXT}</span>
              <span className="freedeck-home-login-notice-text" aria-hidden="true">
                {HOME_LOGIN_NOTICE_TEXT}
              </span>
            </div>
          </div>
        </PanelSectionRow>
      </PanelSection>

      {visibleTasks.length > 0 && (
        <PanelSection>
          {visibleTasks.slice(0, 20).map((task) => (
            <PanelSectionRow key={task.task_id}>
              {TaskProgressRow(task, {
                pausing: pausingTaskId === task.task_id,
                canceling: cancelingTaskId === task.task_id,
                busy: Boolean(pausingTaskId) || Boolean(cancelingTaskId) || Boolean(importingSteamTaskId),
                onPauseToggle: performPauseToggleTask,
                selectingExe: importingSteamTaskId === task.task_id,
                onCancel: performCancelTask,
                onSelectExe: openExeSelectionForTask,
              })}
            </PanelSectionRow>
          ))}
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={onOpenScreenOffDownload} disabled={openingScreenOffDownload}>
              {openingScreenOffDownload ? "息屏下载启动中..." : "息屏下载"}
            </ButtonItem>
          </PanelSectionRow>
        </PanelSection>
      )}

      <PanelSection>
        <PanelSectionRow>
          {!loggedIn && (
            <ButtonItem layout="below" onClick={onLogin} disabled={openingLogin || openingLibrary}>
              {openingLogin ? "登录入口准备中..." : "登录"}
            </ButtonItem>
          )}
          <ButtonItem layout="below" onClick={onOpenLibrary} disabled={openingLibrary || openingLogin}>
            {openingLibrary ? "游戏列表准备中..." : "游戏列表"}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={onOpenFaq}>
            常见问题
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={onOpenSettings}>
            设置
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
    </div>
  );
});

const HomePreviewTabContent = memo(function HomePreviewTabContent() {
  const { installedTotal, onUninstallInstalledGame, previewCoverMap, sortedInstalledGames, uninstallingKey } =
    useHomePanelContext();
  const [proxyBaseUrl, setProxyBaseUrl] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    const adoptBaseUrl = (rawUrl: string) => {
      const candidate = String(rawUrl || "").trim();
      if (!candidate) return;
      try {
        const parsed = new URL(candidate);
        if (!cancelled) {
          setProxyBaseUrl(parsed.origin.replace(/\/+$/, ""));
        }
      } catch {
        // ignore
      }
    };

    adoptBaseUrl(LOCAL_API_ORIGIN_FALLBACK);
    void (async () => {
      try {
        const result = await getTianyiLibraryUrl();
        if (result.status !== "success") return;
        adoptBaseUrl(String(result.url || result.data?.url || ""));
      } catch {
        // keep fallback
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="freedeck-home-tab-pane">
      <div className="freedeck-home-preview-inner">
        <PanelSection title={`游戏预览（已安装 ${installedTotal || sortedInstalledGames.length}）`}>
          {sortedInstalledGames.length > 0 ? (
            sortedInstalledGames.map((item, index) => {
              const uninstallKey = `${item.game_id || ""}::${item.install_path || ""}`;
              const uninstalling = uninstallingKey === uninstallKey;
              const pseudoItem = showcaseCatalogLikeItem(item);
              const cover = previewCoverMap[catalogCoverCacheKey(pseudoItem)] || null;
              return (
                <PanelSectionRow key={`${item.game_id || item.title || "game"}_${index}`}>
                  <div className="freedeck-home-preview-row">
                    <div className="freedeck-home-preview-cover">
                      <HomePreviewCoverImage item={item} cover={cover} proxyBaseUrl={proxyBaseUrl} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={item.title || "未命名游戏"}
                      >
                        {item.title || "未命名游戏"}
                      </div>
                      <div style={{ fontSize: "12px" }}>
                        {`${item.size_text || "-"}${item.status ? ` | ${item.status}` : ""}`}
                      </div>
                      <div style={{ fontSize: "12px" }}>
                        {`游玩时长：${formatPlaytimeText(item.playtime_seconds || 0, item.playtime_text)}${
                          item.playtime_active ? "（进行中）" : ""
                        }`}
                      </div>
                      <div style={{ fontSize: "12px", opacity: 0.72 }}>
                        {`云存档同步：${formatLastPlayedText(item.cloud_save_last_uploaded_at)} ｜ ${formatRelativeElapsedText(
                          item.cloud_save_last_uploaded_at,
                        )}`}
                      </div>
                    </div>
                    <Focusable className="freedeck-home-preview-action" style={{ flex: "0 0 auto" }}>
                      <DialogButton
                        onClick={() => onUninstallInstalledGame(item)}
                        onOKButton={() => onUninstallInstalledGame(item)}
                        disabled={Boolean(uninstallingKey) || uninstalling}
                        className="freedeck-home-preview-uninstall"
                        style={{ width: "32px", minWidth: "32px", height: "32px", padding: 0 }}
                      >
                        <FaTrashAlt />
                      </DialogButton>
                    </Focusable>
                  </div>
                </PanelSectionRow>
              );
            })
          ) : (
            <PanelSectionRow>还没有已安装游戏</PanelSectionRow>
          )}
          <div className={HOME_PREVIEW_FILL_ROW_CLASSNAME}>
            <div />
          </div>
        </PanelSection>
      </div>
    </div>
  );
});

function openHomeAboutQrModal(title: string, imageSrc: string, imageAlt: string): void {
  const Modal = (props: { closeModal?: () => void }) => (
    <ConfirmModal
      strTitle={title}
      strOKButtonText="关闭"
      strCancelButtonText="返回"
      onOK={() => props.closeModal?.()}
      onCancel={() => props.closeModal?.()}
    >
      <div
        style={{
          width: "100%",
          display: "grid",
          gap: "0",
          justifyItems: "center",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "360px",
            aspectRatio: "1 / 1",
            padding: "14px",
            borderRadius: "22px",
            background: "#ffffff",
            boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.06)",
            boxSizing: "border-box",
          }}
        >
          <img
            src={imageSrc}
            alt={imageAlt}
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "contain",
              borderRadius: "16px",
              imageRendering: "crisp-edges",
            }}
          />
        </div>
      </div>
    </ConfirmModal>
  );

  showModal(<Modal />, undefined, { strTitle: title, bNeverPopOut: true });
}

const HomeAboutQrCard = memo(function HomeAboutQrCard(props: {
  title: string;
  imageSrc: string;
  imageAlt: string;
  size?: number;
}) {
  const openPreview = useCallback(
    () => openHomeAboutQrModal(props.title, props.imageSrc, props.imageAlt),
    [props.imageAlt, props.imageSrc, props.title],
  );
  const frameSize = Math.max(72, Number(props.size || 110));

  return (
    <Focusable
      className="freedeck-home-about-qr-focusable"
      onClick={openPreview}
      onOKButton={openPreview}
      onOKActionDescription="查看二维码"
      style={{ width: "100%", display: "block" }}
    >
      <div className="freedeck-home-about-qr-card">
        <div className="freedeck-home-about-qr-title">{props.title}</div>
        <div className="freedeck-home-about-qr-frame" style={{ width: `${frameSize}px` }}>
          <img
            className="freedeck-home-about-qr-image"
            src={props.imageSrc}
            alt={props.imageAlt}
            style={{ imageRendering: "crisp-edges" }}
          />
        </div>
      </div>
    </Focusable>
  );
});

function BottlesPocTestModal(props: {
  closeModal?: () => void;
}) {
  const BOTTLES_FLATPAK_APP_ID = "com.usebottles.bottles";
  const BOTTLES_SHARED_BOTTLE_WIN64 = "Freedeck-Gaming-64";
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);
  const [planning, setPlanning] = useState<boolean>(false);
  const [statusData, setStatusData] = useState<BottlesPocStatusData | null>(null);
  const [selectedGameKey, setSelectedGameKey] = useState<string>("");
  const [planData, setPlanData] = useState<BottlesPocPlanData | null>(null);
  const [compatibilityMode, setCompatibilityMode] = useState<"modern" | "fallback">("modern");
  const [legacyGames, setLegacyGames] = useState<BottlesPocLegacyGameOption[]>([]);

  const normalizePath = useCallback((value: string): string => String(value || "").replace(/\\/g, "/").trim(), []);

  const resolveRelativeExePath = useCallback(
    (installPath: string, exePath: string): string => {
      const normalizedInstall = normalizePath(installPath).replace(/\/+$/, "");
      const normalizedExe = normalizePath(exePath);
      if (normalizedInstall && normalizedExe) {
        const installLower = normalizedInstall.toLowerCase();
        const exeLower = normalizedExe.toLowerCase();
        if (exeLower.startsWith(`${installLower}/`)) {
          return normalizedExe.slice(normalizedInstall.length + 1) || normalizedExe;
        }
      }
      const parts = normalizedExe.split("/").filter(Boolean);
      return parts[parts.length - 1] || normalizedExe;
    },
    [normalizePath],
  );

  const buildFallbackPlan = useCallback(
    (game: BottlesPocLegacyGameOption): BottlesPocPlanData => {
      const installPath = normalizePath(game.install_path);
      const selectedExePath = normalizePath(game.exe_path);
      const selectedExeRel = resolveRelativeExePath(installPath, selectedExePath);
      return {
        game_key: String(game.game_key || ""),
        game_id: String(game.game_id || ""),
        game_title: String(game.title || game.game_id || "未命名游戏"),
        install_path: installPath,
        shortcut_ok: Number(game.steam_app_id || 0) > 0,
        shortcut_exe_path: selectedExePath,
        exe_candidates: selectedExeRel ? [selectedExeRel] : [],
        selected_exe_rel: selectedExeRel,
        selected_exe_path: selectedExePath,
        architecture: "unknown",
        suggested_bottle_name: BOTTLES_SHARED_BOTTLE_WIN64,
        suggested_bottle_arch: "win64",
        commands: {
          install_bottles: `flatpak install -y flathub ${BOTTLES_FLATPAK_APP_ID}`,
          create_bottle: `flatpak run --command=bottles-cli ${BOTTLES_FLATPAK_APP_ID} new --bottle-name "${BOTTLES_SHARED_BOTTLE_WIN64}" --environment gaming --arch win64`,
          test_launch: `flatpak run --command=bottles-cli ${BOTTLES_FLATPAK_APP_ID} run -b "${BOTTLES_SHARED_BOTTLE_WIN64}" -e "${selectedExePath}"`,
        },
        permission_commands: [
          `flatpak override --user ${BOTTLES_FLATPAK_APP_ID} --filesystem=xdg-data/Steam`,
          installPath ? `flatpak override --user ${BOTTLES_FLATPAK_APP_ID} --filesystem="${installPath}"` : "",
        ].filter((item) => Boolean(String(item || "").trim())),
        warnings: [
          "当前是兼容模式：后端 Bottles 专用接口尚未加载，先用旧接口生成手动测试命令",
          "兼容模式无法读取 exe 实际架构，默认按 win64 生成；如果是老游戏可手动改成 win32 后再测试",
        ],
      };
    },
    [normalizePath, resolveRelativeExePath],
  );

  const loadFallbackStatus = useCallback(async (): Promise<BottlesPocStatusData> => {
    const result = await listTianyiPcNoLicenseRepairCandidates();
    if (result.status !== "success" || !result.data) {
      throw new Error(result.message || "读取兼容模式游戏列表失败");
    }
    const items = Array.isArray(result.data.items) ? result.data.items : [];
    setLegacyGames(items);
    setCompatibilityMode("fallback");
    return {
      flatpak_available: false,
      flatpak_path: "",
      bottles_app_id: BOTTLES_FLATPAK_APP_ID,
      bottles_installed: false,
      bottles_cli_ok: false,
      health_ok: false,
      bottle_names: [],
      pc_games: items.map((item) => ({
        game_key: String(item.game_key || ""),
        game_id: String(item.game_id || ""),
        game_title: String(item.title || item.game_id || "未命名游戏"),
        install_path: String(item.install_path || ""),
        exe_candidate_count: item.exe_path ? 1 : 0,
        primary_exe_rel: resolveRelativeExePath(String(item.install_path || ""), String(item.exe_path || "")),
      })),
      commands: {
        install: `flatpak install -y flathub ${BOTTLES_FLATPAK_APP_ID}`,
        list_bottles: `flatpak run --command=bottles-cli ${BOTTLES_FLATPAK_APP_ID} list bottles`,
      },
      message: "当前后端还没有热重载到 Bottles 专用接口，已自动切换到兼容模式。可以先选游戏生成手动测试命令。",
    };
  }, [resolveRelativeExePath]);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      try {
        const result = await getTianyiBottlesPocStatus();
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "读取 Bottles 测试状态失败");
        }
        setCompatibilityMode("modern");
        setLegacyGames([]);
        setStatusData(result.data);
      } catch (_error) {
        const fallbackData = await loadFallbackStatus();
        setStatusData(fallbackData);
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setLoadingStatus(false);
    }
  }, [loadFallbackStatus]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const options = Array.isArray(statusData?.pc_games) ? statusData?.pc_games : [];
    if (options.length <= 0) {
      if (selectedGameKey) setSelectedGameKey("");
      return;
    }
    if (!selectedGameKey || !options.some((item) => item.game_key === selectedGameKey)) {
      setSelectedGameKey(String(options[0]?.game_key || ""));
    }
  }, [selectedGameKey, statusData?.pc_games]);

  const gameOptions = useMemo(
    () =>
      (Array.isArray(statusData?.pc_games) ? statusData?.pc_games : []).map((item) => ({
        data: String(item.game_key || ""),
        label: `${item.game_title} | ${item.primary_exe_rel || `${item.exe_candidate_count} 个 exe 候选`}`,
      })),
    [statusData?.pc_games],
  );

  const commandSummary = useMemo(() => {
    if (!planData) return "";
    const lines: string[] = [];
    const commands = planData.commands || {};
    if (commands.install_bottles) lines.push(`安装 Bottles:\n${commands.install_bottles}`);
    for (const command of Array.isArray(planData.permission_commands) ? planData.permission_commands : []) {
      lines.push(`权限命令:\n${command}`);
    }
    if (commands.create_bottle) lines.push(`创建 Bottle:\n${commands.create_bottle}`);
    if (commands.test_launch) lines.push(`测试启动:\n${commands.test_launch}`);
    return lines.join("\n\n");
  }, [planData]);

  const legacyGameMap = useMemo(() => {
    const out: Record<string, BottlesPocLegacyGameOption> = {};
    for (const item of legacyGames) {
      const key = String(item?.game_key || "");
      if (key) out[key] = item;
    }
    return out;
  }, [legacyGames]);

  const onPlan = useCallback(async () => {
    if (!selectedGameKey || planning) return;
    setPlanning(true);
    try {
      if (compatibilityMode === "fallback") {
        const legacyGame = legacyGameMap[selectedGameKey];
        if (!legacyGame) throw new Error("兼容模式下未找到对应游戏记录");
        setPlanData(buildFallbackPlan(legacyGame));
        return;
      }
      try {
        const result = await planTianyiBottlesPocForGame({ game_key: selectedGameKey });
        if (result.status !== "success" || !result.data) {
          throw new Error(result.message || "生成 Bottles 测试方案失败");
        }
        setPlanData(result.data);
      } catch (_error) {
        const legacyGame = legacyGameMap[selectedGameKey];
        if (!legacyGame) throw new Error("生成测试方案失败，且没有可用的兼容模式回退数据");
        setCompatibilityMode("fallback");
        setPlanData(buildFallbackPlan(legacyGame));
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setPlanning(false);
    }
  }, [buildFallbackPlan, compatibilityMode, legacyGameMap, planning, selectedGameKey]);

  const onCopyCommands = useCallback(async () => {
    if (!commandSummary) return;
    const ok = await copyToClipboard(commandSummary);
    toaster.toast({ title: "DeckyStore", body: ok ? "已复制 Bottles 测试命令" : "复制失败" });
  }, [commandSummary]);

  const infoCardStyle: React.CSSProperties = {
    fontSize: "11px",
    lineHeight: 1.6,
    opacity: 0.92,
    padding: "8px 10px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.06)",
    wordBreak: "break-word",
    whiteSpace: "pre-wrap",
  };

  return (
    <ConfirmModal
      strTitle="Bottles 方案测试"
      strOKButtonText="关闭"
      strCancelButtonText="关闭"
      onOK={() => props.closeModal?.()}
      onCancel={() => props.closeModal?.()}
    >
      <div style={{ display: "grid", gap: "10px", maxHeight: "62vh", overflowY: "auto" }}>
        <div style={infoCardStyle}>
          {loadingStatus
            ? "正在检测 Bottles 环境..."
            : [
                `模式：${compatibilityMode === "fallback" ? "兼容模式" : "完整模式"}`,
                `状态：${String(statusData?.message || "未检测").trim() || "-"}`,
                `Flatpak：${statusData?.flatpak_available ? `已检测到（${statusData?.flatpak_path || "-"})` : "未检测到"}`,
                `Bottles：${statusData?.bottles_installed ? "已安装" : "未安装"}`,
                `CLI：${statusData?.bottles_cli_ok ? "可用" : "不可用"}`,
                `健康检查：${statusData?.health_ok ? "通过" : "未通过"}`,
                `现有 Bottle：${Array.isArray(statusData?.bottle_names) && statusData?.bottle_names.length > 0 ? statusData?.bottle_names.join(" / ") : "无"}`,
                `PC 游戏：${Array.isArray(statusData?.pc_games) ? statusData?.pc_games.length : 0}`,
              ].join("\n")}
        </div>

        <div style={{ display: "flex", gap: "8px", width: "100%" }}>
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <ButtonItem layout="below" onClick={() => void loadStatus()} disabled={loadingStatus || planning}>
              {loadingStatus ? "刷新中..." : "刷新环境"}
            </ButtonItem>
          </div>
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <ButtonItem
              layout="below"
              onClick={() => void onPlan()}
              disabled={loadingStatus || planning || !selectedGameKey}
            >
              {planning ? "生成中..." : "生成测试方案"}
            </ButtonItem>
          </div>
        </div>

        <DropdownItem
          label="选择 PC 游戏"
          rgOptions={gameOptions}
          selectedOption={selectedGameKey}
          disabled={loadingStatus || planning || gameOptions.length <= 0}
          onChange={(option) => setSelectedGameKey(String(option?.data || ""))}
        />

        {statusData?.commands?.install ? (
          <div style={infoCardStyle}>{`推荐安装命令：\n${String(statusData.commands.install || "")}`}</div>
        ) : null}

        {planData ? (
          <>
            <div style={infoCardStyle}>
              {[
                `游戏：${planData.game_title}`,
                `安装目录：${planData.install_path}`,
                `快捷方式：${planData.shortcut_ok ? "已存在" : "未找到"}`,
                `当前快捷方式目标：${planData.shortcut_exe_path || "-"}`,
                `选中 exe：${planData.selected_exe_rel || "-"}`,
                `架构：${planData.architecture || "unknown"}`,
                `建议 Bottle：${planData.suggested_bottle_name} (${planData.suggested_bottle_arch})`,
              ].join("\n")}
            </div>
            {Array.isArray(planData.warnings) && planData.warnings.length > 0 ? (
              <div style={infoCardStyle}>{planData.warnings.join("\n")}</div>
            ) : null}
            <div style={infoCardStyle}>{commandSummary || "没有可展示的测试命令"}</div>
            <div style={{ maxWidth: "320px" }}>
              <ButtonItem layout="below" onClick={() => void onCopyCommands()} disabled={!commandSummary}>
                复制测试命令
              </ButtonItem>
            </div>
          </>
        ) : null}
      </div>
    </ConfirmModal>
  );
}

const HomeFaqTabContent = memo(function HomeFaqTabContent() {
  const [playabilityQr, setPlayabilityQr] = useState<string>(ABOUT_PLAYABILITY_QR);
  const [forceClearingTasks, setForceClearingTasks] = useState<boolean>(false);
  const [rebuildingInstalledRecords, setRebuildingInstalledRecords] = useState<boolean>(false);
  const faqBodyStyle: React.CSSProperties = {
    fontSize: "12px",
    lineHeight: 1.68,
    color: "rgba(232, 240, 247, 0.92)",
  };
  const faqTextWrapStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "2px 0",
  };
  const faqActionWrapStyle: React.CSSProperties = {
    width: "100%",
    maxWidth: "420px",
  };
  const faqListStyle: React.CSSProperties = {
    margin: "6px 0 0",
    paddingLeft: "16px",
    display: "grid",
    gap: "4px",
  };

  useEffect(() => {
    let cancelled = false;
    getFreedeckAboutAssets()
      .then((response) => {
        if (cancelled) return;
        const nextPlayability = String(response?.data?.playability_qr || "").trim();
        if (nextPlayability) setPlayabilityQr(nextPlayability);
      })
      .catch(() => {
        // ignore and keep bundled fallback image
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openRepairModal = useCallback(() => {
    showModal(<EmulatorRepairSelectModal />, undefined, { strTitle: "修复模拟器配置", bNeverPopOut: true });
  }, []);

  const openConfigRepairModal = useCallback(() => {
    showModal(
      <EmulatorRepairSelectModal
        title="模拟器设置修改后没反应"
        statusPlaceholder="选择模拟器后，将优先解锁对应模拟器配置文件权限，并按需清理旧配置"
      />,
      undefined,
      { strTitle: "模拟器设置修改后没反应", bNeverPopOut: true },
    );
  }, []);

  const openBottlesPocModal = useCallback(() => {
    showModal(<BottlesPocTestModal />, undefined, { strTitle: "Bottles 方案测试", bNeverPopOut: true });
  }, []);

  const performForceClearAllTasks = useCallback(async () => {
    if (forceClearingTasks) return;
    setForceClearingTasks(true);
    try {
      const result = await forceClearAllTianyiTasks();
      if (result.status !== "success") {
        throw new Error(result.message || "强制清空下载列表失败");
      }
      const data = (result.data || {}) as Record<string, unknown>;
      const taskCount = Math.max(0, Number(data.task_count || 0));
      toaster.toast({
        title: "DeckyStore",
        body: taskCount > 0 ? `已强制清空下载列表（${taskCount} 个任务）` : "当前下载列表没有可清除的任务",
      });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setForceClearingTasks(false);
    }
  }, [forceClearingTasks]);

  const openForceClearTasksModal = useCallback(() => {
    showModal(
      <ConfirmModal
        strTitle="强制清空下载列表"
        strDescription="将强制清除当前下载列表中的全部任务记录，并尝试停止对应下载/安装流程。\n\n不会删除已经下载到磁盘上的文件。这个操作主要用于处理下载列表里无法正常清除的卡死任务。"
        strOKButtonText={forceClearingTasks ? "清空中..." : "确认强制清空"}
        strCancelButtonText="返回"
        onOK={() => {
          void performForceClearAllTasks();
        }}
      />,
      undefined,
      { strTitle: "强制清空下载列表", bNeverPopOut: true },
    );
  }, [forceClearingTasks, performForceClearAllTasks]);

  const performRebuildInstalledRecords = useCallback(async () => {
    if (rebuildingInstalledRecords) return;
    setRebuildingInstalledRecords(true);
    try {
      const result = await rebuildTianyiInstalledRecordsFromDisk();
      if (result.status !== "success") {
        throw new Error(result.message || "恢复旧版 Freedeck 游戏失败");
      }
      const data = (result.data || {}) as Record<string, unknown>;
      const addedCount = Math.max(0, Number(data.added_count || 0));
      const unresolvedCount = Math.max(0, Number(data.unresolved_count || 0));
      const message = String(data.message || "").trim();
      let body = message || "已完成旧版 Freedeck 游戏恢复";
      if (addedCount > 0 && unresolvedCount > 0) {
        body = `${body}，已重新导入游戏预览和云存档列表，另有 ${unresolvedCount} 个目录仍无法自动识别`;
      } else if (addedCount > 0) {
        body = `${body}，已重新导入游戏预览和云存档列表`;
      } else if (addedCount <= 0 && unresolvedCount > 0) {
        body = `${body}，当前仍有 ${unresolvedCount} 个目录需要手动排查`;
      }
      toaster.toast({ title: "DeckyStore", body });
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setRebuildingInstalledRecords(false);
    }
  }, [rebuildingInstalledRecords]);

  return (
    <div className="freedeck-home-tab-pane" style={{ display: "grid", gap: "14px" }}>
      <PanelSection title="无法上传云存档">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>当前网络环境必须和登录时的网络环境一致，才能正常上传与下载存档。</div>
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="之前在 Freedeck 下载的游戏不显示了">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>
              如果这些游戏以前是用 Freedeck 下载的，但现在没有显示在游戏预览、已安装库或云存档列表里，通常是旧版本没有把它们重新写回已安装记录。
            </div>
            <ul style={faqListStyle}>
              <li>会重新扫描当前安装目录</li>
              <li>尽量识别并导入之前下载过的游戏</li>
              <li>恢复游戏预览和云存档关联</li>
            </ul>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={faqActionWrapStyle}>
            <ButtonItem
              layout="below"
              onClick={() => {
                void performRebuildInstalledRecords();
              }}
              disabled={rebuildingInstalledRecords}
            >
              {rebuildingInstalledRecords ? "修复导入中..." : "恢复之前下载的 Freedeck 游戏"}
            </ButtonItem>
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="模拟器没有正确进行自动配置">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>如果没有自动配置密钥、控制器或语言，可以选择已经安装的模拟器重新执行推荐配置。</div>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={faqActionWrapStyle}>
            <ButtonItem layout="below" onClick={openRepairModal}>
              修复模拟器配置
            </ButtonItem>
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="模拟器设置修改后没反应">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>
              如果修改模拟器设置后退出重进又恢复原样，通常是对应模拟器配置文件被锁成只读或属主异常。
            </div>
            <ul style={faqListStyle}>
              <li>先解锁配置文件权限</li>
              <li>必要时清理历史遗留配置</li>
              <li>处理后再重新进入模拟器修改设置</li>
            </ul>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={faqActionWrapStyle}>
            <ButtonItem layout="below" onClick={openConfigRepairModal}>
              选择模拟器并解锁配置权限
            </ButtonItem>
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="下载列表有任务卡住且无法清除">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>
              如果下载列表里有异常任务一直无法清除，或者点清除后又反复出现，可以使用下面的强制清空按钮。
            </div>
            <ul style={faqListStyle}>
              <li>会强制清掉当前下载列表中的所有任务</li>
              <li>会尽量停止对应的下载或安装流程</li>
              <li>不会删除已经下载到磁盘上的文件</li>
            </ul>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={faqActionWrapStyle}>
            <ButtonItem layout="below" onClick={openForceClearTasksModal} disabled={forceClearingTasks}>
              {forceClearingTasks ? "强制清空中..." : "强制清空下载列表"}
            </ButtonItem>
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="游戏无许可或无法运行">
        <PanelSectionRow>
          <div style={faqTextWrapStyle}>
            <div style={faqBodyStyle}>
              可以先尝试更换兼容层，包括 GE 兼容层。如果提示无许可，可以尝试用 Bottles 运行。
            </div>
            <div style={{ ...faqBodyStyle, marginTop: "6px", color: "rgba(188, 223, 244, 0.96)" }}>
              建议在下载游戏之前先扫码查看游戏可玩性列表，避免做无用功。
            </div>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={faqActionWrapStyle}>
            <ButtonItem layout="below" onClick={openBottlesPocModal}>
              Bottles 方案测试模块
            </ButtonItem>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ width: "100%", maxWidth: "320px" }}>
            <HomeAboutQrCard title="游戏可玩性列表" imageSrc={playabilityQr} imageAlt="游戏可玩性列表二维码" />
          </div>
        </PanelSectionRow>
      </PanelSection>
    </div>
  );
});

function FaqPage() {
  return (
    <div
      className="freedeck-faq-root"
      style={{
        paddingTop: 48,
        paddingBottom: 24,
        minHeight: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
      }}
    >
      <HomeFaqTabContent />
    </div>
  );
}

const HomeAboutTabContent = memo(function HomeAboutTabContent() {
  const [playabilityQr, setPlayabilityQr] = useState<string>(ABOUT_PLAYABILITY_QR);
  const [supportImage, setSupportImage] = useState<string>(ABOUT_SUPPORT_IMAGE);

  useEffect(() => {
    let cancelled = false;
    getFreedeckAboutAssets()
      .then((response) => {
        if (cancelled) return;
        const data = response?.data;
        const nextPlayability = String(data?.playability_qr || "").trim();
        const nextSupport = String(data?.support_image || "").trim();
        if (nextPlayability) setPlayabilityQr(nextPlayability);
        if (nextSupport) setSupportImage(nextSupport);
      })
      .catch(() => {
        // ignore and keep bundled fallback images
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="freedeck-home-tab-pane">
      <PanelSection title="关于">
        <PanelSectionRow>
          <HomeAboutQrCard title="游戏可玩性列表" imageSrc={playabilityQr} imageAlt="游戏可玩性列表二维码" />
        </PanelSectionRow>
        <PanelSectionRow>
          <HomeAboutQrCard
            title="如果喜欢 请支持我（所有收入用于后续开发）"
            imageSrc={supportImage}
            imageAlt="支持 Freedeck 二维码"
            size={165}
          />
        </PanelSectionRow>
      </PanelSection>
    </div>
  );
});

type HomeTabsFrameProps = {
  activeTab: string;
  onShowTab: (tabId: string) => void;
  containerRef: { current: HTMLDivElement | null };
  tabStabilityCss: string;
};

const HomeTabsFrame = memo(function HomeTabsFrame({
  activeTab,
  containerRef,
  onShowTab,
  tabStabilityCss,
}: HomeTabsFrameProps) {
  const tabs = useMemo(
    () => [
      { id: "actions", title: "快捷操作", content: <HomeActionsTabContent /> },
      { id: "preview", title: "游戏预览", content: <HomePreviewTabContent /> },
      { id: "about", title: "关于", content: <HomeAboutTabContent /> },
    ],
    [],
  );

  return (
    <div
      ref={containerRef}
      className="freedeck-home-root"
      style={{
        width: "100%",
        height: "calc(100vh - 96px)",
        minHeight: "calc(100vh - 96px)",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <style>{`${tabStabilityCss}\n${HOME_PANEL_PREVIEW_CSS}`}</style>
      <Tabs tabs={tabs} activeTab={activeTab} onShowTab={onShowTab} autoFocusContents={false} />
    </div>
  );
});

function Content() {
  const [loading, setLoading] = useState<boolean>(true);
  const [state, setState] = useState<PanelState>(EMPTY_STATE);
  const [openingLogin, setOpeningLogin] = useState<boolean>(false);
  const [openingLibrary, setOpeningLibrary] = useState<boolean>(false);
  const [openingScreenOffDownload, setOpeningScreenOffDownload] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("actions");
  const [pausingTaskId, setPausingTaskId] = useState<string>("");
  const [cancelingTaskId, setCancelingTaskId] = useState<string>("");
  const [importingSteamTaskId, setImportingSteamTaskId] = useState<string>("");
  const [uninstallingKey, setUninstallingKey] = useState<string>("");
  const syncingRef = useRef<boolean>(false);
  const latestStateRef = useRef<PanelState>(EMPTY_STATE);
  const cancelingTaskIdsRef = useRef<Set<string>>(new Set());
  const latestStateSignatureRef = useRef<string>("");
  const failedTaskDismissTimersRef = useRef<Record<string, number>>({});
  const promptedExeTasksRef = useRef<Set<string>>(new Set());
  const pendingExeSelectionTasksRef = useRef<Set<string>>(new Set());
  const pendingExeSelectionTimersRef = useRef<Record<string, number>>({});
  const steamRestartWatchReadyRef = useRef<boolean>(false);
  const steamRestartPromptedEventsRef = useRef<Set<string>>(new Set());
  const latestPendingSteamRestartEventRef = useRef<string>("");
  const recentActiveUntilRef = useRef<number>(0);
  const steamRestartTaskKeyRef = useRef<Map<string, string>>(new Map());
  const [previewCoverMap, setPreviewCoverMap] = useState<Record<string, CatalogCoverData>>({});
  const previewCoverMapRef = useRef<Record<string, CatalogCoverData>>({});
  const previewCoverPendingRef = useRef<Record<string, boolean>>({});
  const contentContainerRef = useRef<HTMLDivElement | null>(null);
  const tabStabilityCss = useMemo(
    () => `
      .freedeck-home-root [class*="TabContentsScroll"],
      .freedeck-home-root [class*="TabContents"],
      .freedeck-home-root [class*="TabContent"],
      .freedeck-home-root [class*="ScrollPanel"] {
        scrollbar-gutter: stable both-edges !important;
        overflow-y: auto !important;
      }
      .freedeck-home-root [class*="TabHeaderRowWrapper"],
      .freedeck-home-root [class*="TabRowTabs"],
      .freedeck-home-root [class*="TabsRowScroll"],
      .freedeck-home-root [class*="TabRow"],
      .freedeck-home-root [class*="TabRowSpacer"],
      .freedeck-home-root [class*="Left"],
      .freedeck-home-root [class*="Right"],
      .freedeck-home-root [class*="Glyphs"],
      .freedeck-home-root [class*="Arrows"] {
        transition: none !important;
        animation: none !important;
        scroll-behavior: auto !important;
        transform: none !important;
      }
      .freedeck-home-root [role="tablist"] {
        scroll-behavior: auto !important;
      }
    `,
    [],
  );

  useEffect(() => {
    const classMap = getGamepadTabClassMap();
    if (!classMap) return;
    const styleId = "freedeck-home-tabs-no-jitter";
    if (document.getElementById(styleId)) return;
    const style = document.createElement("style");
    style.id = styleId;
    const scope = ".freedeck-home-root";
    const rules: string[] = [];
    if (classMap.TabsRowScroll) {
      rules.push(`${scope} .${classMap.TabsRowScroll}{scroll-behavior:auto !important;}`);
    }
    if (classMap.TabRowTabs) {
      rules.push(`${scope} .${classMap.TabRowTabs}{transition:none !important;}`);
      rules.push(`${scope} .${classMap.TabRowTabs}{scroll-snap-type:none !important;}`);
    }
    if (classMap.Tab) {
      rules.push(`${scope} .${classMap.Tab}{transition:none !important;}`);
    }
    style.textContent = rules.join("\n");
    document.head.appendChild(style);
  }, []);

  useEffect(() => {
    previewCoverMapRef.current = previewCoverMap;
  }, [previewCoverMap]);

  useEffect(() => {
    setGlobalScreenOffDownloadState(state.screen_off_download || EMPTY_SCREEN_OFF_DOWNLOAD_STATE);
  }, [state.screen_off_download]);

  useEffect(() => {
    const handle = window.requestAnimationFrame(() => {
      resetDeckyTabRowScroll(contentContainerRef.current);
    });
    return () => window.cancelAnimationFrame(handle);
  }, [activeTab]);

  const resolveContentPollMode = useCallback((panelState: PanelState): PanelPollMode => {
    if (document.hidden) return PANEL_POLL_MODE_BACKGROUND;
    const now = Date.now();
    const screenOffDownload = normalizeScreenOffDownloadState(
      panelState.screen_off_download || EMPTY_SCREEN_OFF_DOWNLOAD_STATE,
    );
    if (screenOffDownload.enabled) {
      return PANEL_POLL_MODE_ACTIVE;
    }
    const tasks = Array.isArray(panelState.tasks) ? panelState.tasks : [];
    const hasActiveTasks = countActiveTasks(tasks) > 0;
    const hasInstallTail =
      tasks.some((task) => isTaskInstallInFlight(task) || isTaskAwaitingSteamImport(task)) || false;
    if (hasActiveTasks || hasInstallTail) {
      recentActiveUntilRef.current = now + PANEL_ACTIVE_GRACE_MS;
      return PANEL_POLL_MODE_ACTIVE;
    }
    if (recentActiveUntilRef.current > now) {
      return PANEL_POLL_MODE_ACTIVE;
    }
    return PANEL_POLL_MODE_IDLE;
  }, []);

  const applyScreenOffDownloadState = useCallback((nextState: ScreenOffDownloadState) => {
    const normalizedScreenOff = normalizeScreenOffDownloadState(nextState);
    setState((prev) => {
      const nextPanelState: PanelState = {
        ...prev,
        screen_off_download: normalizedScreenOff,
      };
      latestStateRef.current = nextPanelState;
      latestStateSignatureRef.current = JSON.stringify(nextPanelState);
      return nextPanelState;
    });
  }, []);

  const syncState = useCallback(async (pollMode: PanelPollMode = PANEL_POLL_MODE_IDLE) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const result = await withTimeout(
        getTianyiPanelState({
          poll_mode: pollMode,
          visible: !document.hidden,
          has_focus: document.hasFocus(),
        }),
        PANEL_REQUEST_TIMEOUT_MS,
        "读取面板状态超时，请稍后重试",
      );
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "读取状态失败");
      }
      const next = result.data;
      const normalized: PanelState = {
        login: next.login || EMPTY_STATE.login,
        quark_login: (next as unknown as { quark_login?: LoginState }).quark_login || EMPTY_STATE.quark_login,
        baidu_login: (next as unknown as { baidu_login?: LoginState }).baidu_login || EMPTY_STATE.baidu_login,
        baidu_openapi_login:
          (next as unknown as { baidu_openapi_login?: BaiduOpenApiLoginState }).baidu_openapi_login ||
          EMPTY_STATE.baidu_openapi_login,
        baidu_alist_auth_login:
          (next as unknown as { baidu_alist_auth_login?: BaiduAlistAuthLoginState }).baidu_alist_auth_login ||
          EMPTY_STATE.baidu_alist_auth_login,
        ctfile_login: (next as unknown as { ctfile_login?: CtfileLoginState }).ctfile_login || EMPTY_STATE.ctfile_login,
        installed: next.installed || EMPTY_STATE.installed,
        tasks: next.tasks || [],
        settings: Object.assign({}, EMPTY_SETTINGS, next.settings || {}),
        library_url: next.library_url || "",
        login_capture: (next as unknown as { login_capture?: Record<string, unknown> }).login_capture || {},
        baidu_login_capture:
          (next as unknown as { baidu_login_capture?: Record<string, unknown> }).baidu_login_capture || {},
        power_diagnostics: next.power_diagnostics || {},
        store_health: (next as unknown as { store_health?: Record<string, unknown> }).store_health || {},
        background_health: (next as unknown as { background_health?: Record<string, unknown> }).background_health || {},
        subsystem_health: (next as unknown as { subsystem_health?: Record<string, unknown> }).subsystem_health || {},
        screen_off_download: normalizeScreenOffDownloadState(
          (next as unknown as { screen_off_download?: ScreenOffDownloadState }).screen_off_download || {},
        ),
      };
      const nextSignature = JSON.stringify(normalized);
      setUiPrefsFromSettings(normalized.settings);
      latestStateRef.current = normalized;
      if (countActiveTasks(normalized.tasks || []) > 0) {
        recentActiveUntilRef.current = Date.now() + PANEL_ACTIVE_GRACE_MS;
      }
      if (latestStateSignatureRef.current !== nextSignature) {
        latestStateSignatureRef.current = nextSignature;
        setState(normalized);
      }
    } finally {
      syncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    let firstRun = true;
    let timer = 0;

    const clearTimer = () => {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = 0;
    };

    const scheduleNext = () => {
      if (!alive) return;
      clearTimer();
      const mode = resolveContentPollMode(latestStateRef.current);
      const delay = pollIntervalByMode(mode);
      timer = window.setTimeout(() => {
        void runPoll(false);
      }, delay);
    };

    const runPoll = async (showErrorToast: boolean) => {
      if (!alive) return;
      const mode = resolveContentPollMode(latestStateRef.current);
      try {
        await syncState(mode);
      } catch (error) {
        if (showErrorToast && alive) {
          toaster.toast({ title: "DeckyStore", body: String(error) });
        }
      } finally {
        if (firstRun) {
          firstRun = false;
          if (alive) setLoading(false);
        }
        scheduleNext();
      }
    };

    const handleVisibilityChange = () => {
      if (!alive) return;
      clearTimer();
      if (document.hidden) {
        scheduleNext();
        return;
      }
      void runPoll(false);
    };

    const handleFocus = () => {
      if (!alive) return;
      clearTimer();
      void runPoll(false);
    };

    const handleBlur = () => {
      if (!alive) return;
      clearTimer();
      scheduleNext();
    };

    void runPoll(true);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);

    return () => {
      alive = false;
      clearTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("blur", handleBlur);
    };
  }, [resolveContentPollMode, syncState]);

  useEffect(() => {
    const timers = failedTaskDismissTimersRef.current;
    const taskIds = new Set<string>();

    for (const task of state.tasks || []) {
      const taskId = String(task.task_id || "").trim();
      if (!taskId) continue;
      taskIds.add(taskId);
    }

    for (const [taskId, handle] of Object.entries(timers)) {
      if (!taskIds.has(taskId)) {
        window.clearTimeout(handle);
        delete timers[taskId];
      }
    }
  }, [state.tasks]);

  useEffect(() => {
    return () => {
      const timers = failedTaskDismissTimersRef.current;
      for (const handle of Object.values(timers)) {
        window.clearTimeout(handle);
      }
      failedTaskDismissTimersRef.current = {};
    };
  }, []);

  const onLogin = useCallback(async () => {
    if (openingLogin) return;
    setOpeningLogin(true);
    try {
      Navigation.Navigate(LOGIN_ROUTE);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setOpeningLogin(false);
    }
  }, [openingLogin]);

  const onOpenLibrary = useCallback(async () => {
    if (openingLibrary) return;
    setOpeningLibrary(true);
    try {
      try {
        Router.CloseSideMenus?.();
      } catch {
        // 忽略菜单关闭失败。
      }
      Navigation.Navigate(buildLibraryRoute("full", true));
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setOpeningLibrary(false);
    }
  }, [openingLibrary]);

  const onOpenSettings = useCallback(() => {
    try {
      Router.CloseSideMenus?.();
    } catch {
      // 忽略菜单关闭失败。
    }
    try {
      Navigation.Navigate(SETTINGS_ROUTE);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `打开设置失败：${error}` });
    }
  }, []);

  const onOpenFaq = useCallback(() => {
    focusDeckyTabRow(contentContainerRef.current, HOME_PANEL_TABS_META);
    try {
      Router.CloseSideMenus?.();
    } catch {
      // 忽略菜单关闭失败。
    }
    try {
      Navigation.Navigate(FAQ_ROUTE);
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: `打开常见问题失败：${error}` });
    }
  }, []);

  const applyScreenOffDownloadPatch = useCallback(
    async (patch: ScreenOffDownloadPayload): Promise<ScreenOffDownloadState | null> => {
      const result = await updateScreenOffDownloadMode(patch);
      if (result.status !== "success" || !result.data) {
        throw new Error(result.message || "更新息屏下载状态失败");
      }
      const normalized = normalizeScreenOffDownloadState(result.data || {});
      applyScreenOffDownloadState(normalized);
      return normalized;
    },
    [applyScreenOffDownloadState],
  );

  const onOpenScreenOffDownload = useCallback(async () => {
    if (openingScreenOffDownload) return;
    const currentScreenOffState = normalizeScreenOffDownloadState(
      latestStateRef.current.screen_off_download || EMPTY_SCREEN_OFF_DOWNLOAD_STATE,
    );
    if (!currentScreenOffState.enabled && countActiveTasks(latestStateRef.current.tasks || []) <= 0) {
      toaster.toast({ title: "DeckyStore", body: "当前没有进行中的下载任务" });
      return;
    }
    setOpeningScreenOffDownload(true);
    try {
      const nextState = currentScreenOffState.enabled
        ? currentScreenOffState
        : await applyScreenOffDownloadPatch({ enabled: true });
      if (nextState) {
        setGlobalScreenOffDownloadState(nextState);
      }
    } catch (error) {
      toaster.toast({ title: "DeckyStore", body: String(error) });
    } finally {
      setOpeningScreenOffDownload(false);
    }
  }, [applyScreenOffDownloadPatch, openingScreenOffDownload]);

  const executeCancelTask = useCallback(
    async (task: TaskItem, deleteFiles?: boolean) => {
      const taskId = String(task.task_id || "").trim();
      if (!taskId || cancelingTaskId || pausingTaskId || cancelingTaskIdsRef.current.has(taskId)) return;
      cancelingTaskIdsRef.current.add(taskId);
      setCancelingTaskId(taskId);
      try {
        const status = String(task.status || "").trim().toLowerCase();
        const isInstallCancel = isTaskInstallInFlight(task);
        const isInstallDismiss = isTaskClearable(task) && status !== "error";

        const payload: CancelTaskPayload = { task_id: taskId };
        if (typeof deleteFiles === "boolean") payload.delete_files = deleteFiles;

        const result = isInstallCancel
          ? await cancelTianyiInstall(payload)
          : isInstallDismiss
            ? await dismissTianyiTask(payload)
            : await cancelTianyiTask(payload);
        if (result.status !== "success") {
          throw new Error(result.message || "取消失败");
        }

        const keepFiles = typeof deleteFiles === "boolean" && !deleteFiles;
        const removedFiles = typeof deleteFiles === "boolean" && deleteFiles;
        toaster.toast({
          title: "DeckyStore",
          body:
            status === "error"
              ? removedFiles
                ? "已清除失败任务并删除文件"
                : keepFiles
                  ? "已清除失败任务（保留文件）"
                  : "已清除失败任务"
              : isInstallCancel
                ? "已取消安装"
                : isInstallDismiss
                  ? removedFiles
                    ? "已清除任务并删除文件"
                    : keepFiles
                      ? "已清除任务（保留文件）"
                      : "已清除任务"
                  : removedFiles
                    ? "已取消下载并删除文件"
                    : keepFiles
                      ? "已取消下载（保留文件）"
                      : "已取消下载",
        });
        await syncState();
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        cancelingTaskIdsRef.current.delete(taskId);
        setCancelingTaskId("");
      }
    },
    [cancelingTaskId, pausingTaskId, syncState],
  );

  const performPauseToggleTask = useCallback(
    async (task: TaskItem) => {
      const taskId = String(task.task_id || "").trim();
      if (!taskId || pausingTaskId || cancelingTaskId) return;
      const status = String(task.status || "").trim().toLowerCase();
      if (!["active", "waiting", "paused"].includes(status)) return;

      setPausingTaskId(taskId);
      try {
        let handled = false;
        let lastError: unknown = null;
        try {
          await postFreedeckLocalJson(
            status === "paused" ? "/api/tianyi/download/resume" : "/api/tianyi/download/pause",
            { task_id: taskId },
            state.library_url || "",
          );
          handled = true;
        } catch (error) {
          lastError = error;
        }
        if (!handled) {
          const result =
            status === "paused" ? await resumeTianyiTask({ task_id: taskId }) : await pauseTianyiTask({ task_id: taskId });
          if (result.status !== "success") {
            throw new Error(String(result.message || lastError || (status === "paused" ? "恢复失败" : "暂停失败")));
          }
        }
        toaster.toast({
          title: "DeckyStore",
          body: status === "paused" ? "已继续下载" : "已暂停下载",
        });
        await syncState();
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setPausingTaskId("");
      }
    },
    [cancelingTaskId, pausingTaskId, state.library_url, syncState],
  );

  const performCancelTask = useCallback(
    (task: TaskItem) => {
      const title = String(task.game_title || task.game_name || task.file_name || "该任务").trim();
      const status = String(task.status || "").trim().toLowerCase();
      const isClearable = isTaskClearable(task);
      const isInstallCancel = isTaskInstallInFlight(task);
      const modalTitle = isClearable ? "清除任务" : isInstallCancel ? "取消安装" : "取消下载";
      const okText = isClearable ? "仅清除列表" : isInstallCancel ? "取消安装" : "取消下载";
      const description =
        status === "error"
          ? `将清除「${title}」的失败记录。\n\n已下载文件会保留在磁盘，不会被自动删除。`
          : isClearable
            ? `将清除「${title}」的下载/安装记录。\n\n已下载文件会保留在磁盘，不会被自动删除。`
            : isInstallCancel
              ? `将取消「${title}」的安装流程。\n\n已经下载到磁盘的文件会保留。`
              : `将取消「${title}」的下载任务。\n\n已经下载到磁盘的文件会保留，之后可以继续续传或手动处理。`;

      const Modal = (props: { closeModal?: () => void }) => (
        <ConfirmModal
          strTitle={modalTitle}
          strOKButtonText={okText}
          strCancelButtonText="关闭"
          onOK={() => {
            props.closeModal?.();
            void executeCancelTask(task, false);
          }}
          onCancel={() => {
            props.closeModal?.();
          }}
        >
          <div style={{ fontSize: "13px", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{description}</div>
        </ConfirmModal>
      );

      showModal(<Modal />);
    },
    [executeCancelTask],
  );

  const installedGames = useMemo(() => state.installed?.preview || [], [state.installed]);
  const installedGameIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of installedGames) {
      const gameId = String(item.game_id || "").trim();
      if (gameId) set.add(gameId);
    }
    return set;
  }, [installedGames]);
  const visibleTasks = useMemo(
    () =>
      [...(state.tasks || [])]
        .filter((task) => !shouldHideTaskFromPanel(task, installedGameIds))
        .sort((left, right) => {
          const weightDiff = taskPanelSortWeight(left) - taskPanelSortWeight(right);
          if (weightDiff !== 0) return weightDiff;
          return Math.max(0, Number(right.updated_at || 0)) - Math.max(0, Number(left.updated_at || 0));
        }),
    [installedGameIds, state.tasks],
  );
  const pendingSteamRestartTasks = useMemo(
    () =>
      [...(state.tasks || [])]
        .filter((task) => isTaskPendingSteamRestart(task))
        .sort((left, right) => Math.max(0, Number(right.updated_at || 0)) - Math.max(0, Number(left.updated_at || 0))),
    [state.tasks],
  );

  const onOpenRestartSteamForCompletedTasks = useCallback(() => {
    if (pendingSteamRestartTasks.length <= 0) return;
    const titles = pendingSteamRestartTasks
      .map((task) => String(task.game_title || task.game_name || task.file_name || "").trim())
      .filter(Boolean);
    const taskIds = pendingSteamRestartTasks.map((task) => String(task.task_id || "").trim()).filter(Boolean).sort();
    const dedupedTitles = Array.from(new Set(titles));
    const leadText =
      dedupedTitles.length <= 1
        ? `已导入「${dedupedTitles[0] || "该游戏"}」到 Steam 库，重启 Steam 后可立即生效。`
        : `已有 ${pendingSteamRestartTasks.length} 个已完成任务等待重启 Steam 后生效：${dedupedTitles.slice(0, 3).join("、")}${
            dedupedTitles.length > 3 ? " 等" : ""
          }。`;
    showRestartSteamPrompt({
      id: `steam-import:pending:manual:${taskIds.join(",") || pendingSteamRestartTasks.length}:${Date.now()}`,
      message: leadText,
    });
  }, [pendingSteamRestartTasks]);

  const buildSteamRestartEventKey = useCallback((task: Partial<TaskItem> | null | undefined) => {
    return buildSteamRestartTaskEventKey(task);
  }, []);

  const clearPendingExeSelectionTask = useCallback((taskId: string) => {
    const normalizedTaskId = String(taskId || "").trim();
    if (!normalizedTaskId) return;
    const timerId = pendingExeSelectionTimersRef.current[normalizedTaskId];
    if (typeof timerId === "number") {
      window.clearTimeout(timerId);
      delete pendingExeSelectionTimersRef.current[normalizedTaskId];
    }
    pendingExeSelectionTasksRef.current.delete(normalizedTaskId);
  }, []);

  const holdPendingExeSelectionTask = useCallback(
    (taskId: string, delayMs = 900) => {
      const normalizedTaskId = String(taskId || "").trim();
      if (!normalizedTaskId) return;
      clearPendingExeSelectionTask(normalizedTaskId);
      pendingExeSelectionTasksRef.current.add(normalizedTaskId);
      pendingExeSelectionTimersRef.current[normalizedTaskId] = window.setTimeout(() => {
        clearPendingExeSelectionTask(normalizedTaskId);
      }, Math.max(150, delayMs));
    },
    [clearPendingExeSelectionTask],
  );

  useEffect(() => {
    return () => {
      for (const timerId of Object.values(pendingExeSelectionTimersRef.current)) {
        if (typeof timerId === "number") {
          window.clearTimeout(timerId);
        }
      }
      pendingExeSelectionTimersRef.current = {};
      pendingExeSelectionTasksRef.current.clear();
    };
  }, []);

  const promptSteamRestartForTask = useCallback((task: Partial<TaskItem> | null | undefined) => {
    const eventKey = buildSteamRestartEventKey(task);
    if (!eventKey || !Boolean(task?.steam_needs_restart)) return false;
    if (steamRestartPromptedEventsRef.current.has(eventKey)) return false;
    const title = String(task?.game_title || task?.game_name || task?.file_name || "该游戏").trim() || "该游戏";
    const shown = showRestartSteamPrompt({
      id: eventKey,
      message: `已导入「${title}」到 Steam 库，重启 Steam 后可立即生效。`,
    });
    if (shown) {
      steamRestartPromptedEventsRef.current.add(eventKey);
    }
    return shown;
  }, [buildSteamRestartEventKey]);

  const performImportTaskToSteam = useCallback(
    async (taskId: string, exeRelPath: string) => {
      const targetTaskId = String(taskId || "").trim();
      const rel = String(exeRelPath || "").trim();
      if (!targetTaskId || !rel || importingSteamTaskId) return;
      clearPendingExeSelectionTask(targetTaskId);
      pendingExeSelectionTasksRef.current.add(targetTaskId);
      setImportingSteamTaskId(targetTaskId);
      try {
        const result = await importTianyiTaskToSteam({ task_id: targetTaskId, exe_rel_path: rel });
        if (result.status !== "success") {
          throw new Error(result.message || "导入 Steam 失败");
        }
        const payload = (result.data || {}) as Record<string, unknown>;
        const ok = Boolean(payload.ok);
        const appId = Number(payload.appid_unsigned || 0);
        const message = String(payload.message || "").trim();
        const needsRestart = Boolean(payload.needs_restart);
        if (ok) {
          toaster.toast({
            title: "DeckyStore",
            body: appId > 0 ? `已加入 Steam（AppID ${appId}）` : "已加入 Steam",
          });
        } else {
          toaster.toast({ title: "DeckyStore", body: `Steam 导入失败：${message || "未知错误"}` });
        }
        await syncState();
        const refreshedTask =
          (latestStateRef.current.tasks || []).find((item) => String(item.task_id || "").trim() === targetTaskId) || null;
        const refreshedSteamStatus = String(refreshedTask?.steam_import_status || "").trim().toLowerCase();
        if (refreshedTask && refreshedSteamStatus === "needs_exe") {
          holdPendingExeSelectionTask(targetTaskId);
        } else {
          clearPendingExeSelectionTask(targetTaskId);
        }
        if (ok && needsRestart) {
          if (refreshedTask) {
            promptSteamRestartForTask(refreshedTask);
          }
        }
      } catch (error) {
        holdPendingExeSelectionTask(targetTaskId);
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setImportingSteamTaskId("");
      }
    },
    [clearPendingExeSelectionTask, holdPendingExeSelectionTask, importingSteamTaskId, promptSteamRestartForTask, syncState],
  );

  const openExeSelectionForTask = useCallback(
    (task: TaskItem) => {
      const taskId = String(task.task_id || "").trim();
      const title = String(task.game_title || task.game_name || task.file_name || "未命名任务");
      const installPath = String(task.installed_path || "").trim();
      const candidates = Array.isArray(task.steam_exe_candidates) ? task.steam_exe_candidates : [];
      if (!taskId || candidates.length < 2) {
        toaster.toast({ title: "DeckyStore", body: "未找到可选择的启动程序" });
        return;
      }
      if (pendingExeSelectionTasksRef.current.has(taskId) || importingSteamTaskId === taskId) {
        return;
      }
      promptedExeTasksRef.current.add(taskId);
      showModal(
        <SteamExeSelectModal
          taskTitle={title}
          installPath={installPath}
          candidates={candidates}
          onConfirm={(exeRelPath) => {
            clearPendingExeSelectionTask(taskId);
            pendingExeSelectionTasksRef.current.add(taskId);
            void performImportTaskToSteam(taskId, exeRelPath);
          }}
        />,
      );
    },
    [clearPendingExeSelectionTask, importingSteamTaskId, performImportTaskToSteam],
  );

  useEffect(() => {
    const activeTaskIds = new Set<string>();
    for (const task of state.tasks || []) {
      const taskId = String(task.task_id || "").trim();
      if (!taskId) continue;
      activeTaskIds.add(taskId);
      const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
      const candidates = Array.isArray(task.steam_exe_candidates) ? task.steam_exe_candidates : [];
      const stillNeedsExe = isTaskInstallReady(task) && steamStatus === "needs_exe" && candidates.length > 1;
      if (stillNeedsExe) continue;
      promptedExeTasksRef.current.delete(taskId);
      clearPendingExeSelectionTask(taskId);
    }

    for (const taskId of Array.from(promptedExeTasksRef.current)) {
      if (!activeTaskIds.has(taskId)) {
        promptedExeTasksRef.current.delete(taskId);
      }
    }
    for (const taskId of Array.from(pendingExeSelectionTasksRef.current)) {
      if (!activeTaskIds.has(taskId)) {
        clearPendingExeSelectionTask(taskId);
      }
    }
  }, [clearPendingExeSelectionTask, state.tasks]);

  useEffect(() => {
    if (importingSteamTaskId) return;
    for (const task of state.tasks || []) {
      const taskId = String(task.task_id || "").trim();
      if (!taskId) continue;
      if (promptedExeTasksRef.current.has(taskId)) continue;
      if (pendingExeSelectionTasksRef.current.has(taskId)) continue;
      const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
      const candidates = Array.isArray(task.steam_exe_candidates) ? task.steam_exe_candidates : [];
      if (!isTaskInstallReady(task)) continue;
      if (steamStatus !== "needs_exe") continue;
      if (candidates.length < 2) continue;
      openExeSelectionForTask(task);
      break;
    }
  }, [importingSteamTaskId, openExeSelectionForTask, state.tasks]);

  useEffect(() => {
    if (loading) return;
    const tasks = state.tasks || [];
    const tracked = steamRestartTaskKeyRef.current;
    const activeTaskIds = new Set<string>();
    const shouldPromptTask = (prevKey: string | undefined, task: TaskItem) => {
      const currentSteamStatus = String(task.steam_import_status || "").trim().toLowerCase();
      const currentSteamNeedsRestart = Boolean(task.steam_needs_restart);
      if (!isTaskInstallReady(task) || currentSteamStatus !== "done" || !currentSteamNeedsRestart) return false;
      const eventKey = buildSteamRestartEventKey(task);
      if (!eventKey || steamRestartPromptedEventsRef.current.has(eventKey)) return false;
      if (!prevKey) return true;
      const prevParts = String(prevKey || "").split("|");
      const prevSteamStatus = String(prevParts[2] || "").trim().toLowerCase();
      const prevSteamNeedsRestart = String(prevParts[3] || "0").trim() === "1";
      return prevSteamStatus !== "done" || !prevSteamNeedsRestart;
    };
    if (!steamRestartWatchReadyRef.current) {
      for (const task of tasks) {
        const taskId = String(task.task_id || "").trim();
        if (!taskId) continue;
        activeTaskIds.add(taskId);
        const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
        const archiveState = String(task.archive_state || "").trim().toLowerCase();
        const installStatus = String(task.install_status || "").trim().toLowerCase();
        const steamNeedsRestart = Boolean(task.steam_needs_restart);
        tracked.set(taskId, `${archiveState}|${installStatus}|${steamStatus}|${steamNeedsRestart ? 1 : 0}`);
      }
      if (!isRestartPromptTaskHistorySeeded()) {
        for (const task of tasks) {
          if (!isTaskPendingSteamRestart(task)) continue;
          const eventKey = buildSteamRestartEventKey(task);
          if (eventKey) {
            markRestartPromptHandled(eventKey);
            steamRestartPromptedEventsRef.current.add(eventKey);
          }
        }
        setRestartPromptTaskHistorySeeded();
      } else {
        for (const task of tasks) {
          if (!shouldPromptTask(undefined, task)) continue;
          promptSteamRestartForTask(task);
        }
      }
      for (const taskId of Array.from(tracked.keys())) {
        if (!activeTaskIds.has(taskId)) tracked.delete(taskId);
      }
      steamRestartWatchReadyRef.current = true;
      return;
    }

    for (const task of tasks) {
      const taskId = String(task.task_id || "").trim();
      if (!taskId) continue;
      activeTaskIds.add(taskId);
      const installStatus = String(task.install_status || "").trim().toLowerCase();
      const archiveState = String(task.archive_state || "").trim().toLowerCase();
      const steamStatus = String(task.steam_import_status || "").trim().toLowerCase();
      const steamNeedsRestart = Boolean(task.steam_needs_restart);
      const nextKey = `${archiveState}|${installStatus}|${steamStatus}|${steamNeedsRestart ? 1 : 0}`;
      const prevKey = tracked.get(taskId);
      tracked.set(taskId, nextKey);
      if (prevKey === nextKey) continue;
      if (shouldPromptTask(prevKey, task)) {
        promptSteamRestartForTask(task);
      }
    }
    for (const taskId of Array.from(tracked.keys())) {
      if (!activeTaskIds.has(taskId)) tracked.delete(taskId);
    }
  }, [buildSteamRestartEventKey, loading, promptSteamRestartForTask, state.tasks]);

  useEffect(() => {
    if (loading) return;
    const latestPendingTask = pendingSteamRestartTasks[0];
    const eventKey = buildSteamRestartEventKey(latestPendingTask);
    if (!eventKey) {
      latestPendingSteamRestartEventRef.current = "";
      return;
    }
    if (latestPendingSteamRestartEventRef.current === eventKey) return;
    latestPendingSteamRestartEventRef.current = eventKey;
    promptSteamRestartForTask(latestPendingTask);
  }, [buildSteamRestartEventKey, loading, pendingSteamRestartTasks, promptSteamRestartForTask]);

  const sortedInstalledGames = useMemo(() => {
    const list = [...installedGames];
    list.sort((a, b) =>
      String(a.title || "").localeCompare(String(b.title || ""), "zh-Hans-CN", {
        sensitivity: "base",
        numeric: true,
      }),
    );
    return list;
  }, [installedGames]);
  const previewProxyBaseUrl = useMemo(() => {
    const candidates = [String(state.library_url || "").trim(), LOCAL_API_ORIGIN_FALLBACK];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const parsed = new URL(candidate);
        return parsed.origin.replace(/\/+$/, "");
      } catch {
        // ignore
      }
    }
    return "";
  }, [state.library_url]);
  const ensurePreviewCover = useCallback(async (item: InstalledGameItem | null | undefined) => {
    const pseudoItem = showcaseCatalogLikeItem(item);
    const cacheKey = catalogCoverCacheKey(pseudoItem);
    if (!cacheKey) return;
    const existingCover = previewCoverMapRef.current[cacheKey];
    if (existingCover && hasPositiveCatalogCoverData(existingCover)) return;
    if (previewCoverPendingRef.current[cacheKey]) return;

    const seededCover = normalizeCatalogCoverData(
      {
        cover_url: String(item?.cover_url || ""),
        square_cover_url: String(item?.square_cover_url || ""),
      },
      Number(item?.steam_app_id || 0),
    );
    const seededCandidates = buildPreferredCoverCandidates(pseudoItem, seededCover, previewProxyBaseUrl).filter(Boolean);
    if (seededCandidates.length > 0) {
      previewCoverMapRef.current = { ...previewCoverMapRef.current, [cacheKey]: seededCover };
      warmLibraryCoverCandidates(seededCandidates, 3);
      setPreviewCoverMap((prev) => ({ ...prev, [cacheKey]: seededCover }));
      return;
    }

    previewCoverPendingRef.current[cacheKey] = true;
    try {
      const result = await resolveTianyiCatalogCover({
        game_id: String(item?.game_id || ""),
        title: String(item?.title || ""),
        categories: String(item?.categories || item?.platform || ""),
      });
      const resolvedCover = normalizeCatalogCoverData(result.status === "success" ? result.data : null, Number(item?.steam_app_id || 0));
      const finalCover = hasPositiveCatalogCoverData(resolvedCover) ? resolvedCover : seededCover;
      previewCoverMapRef.current = { ...previewCoverMapRef.current, [cacheKey]: finalCover };
      warmLibraryCoverCandidates(buildPreferredCoverCandidates(pseudoItem, finalCover, previewProxyBaseUrl), 3);
      setPreviewCoverMap((prev) => ({ ...prev, [cacheKey]: finalCover }));
    } catch {
      const fallbackCover = normalizeCatalogCoverData(null, Number(item?.steam_app_id || 0));
      previewCoverMapRef.current = { ...previewCoverMapRef.current, [cacheKey]: fallbackCover };
      setPreviewCoverMap((prev) => ({ ...prev, [cacheKey]: fallbackCover }));
    } finally {
      delete previewCoverPendingRef.current[cacheKey];
    }
  }, [previewProxyBaseUrl]);
  const loginStatusText = useMemo(() => {
    if (!state.login.logged_in) return "没登录";
    const account = String(state.login.user_account || "").trim() || "未知账号";
    return `已登录：${account}（账号）`;
  }, [state.login.logged_in, state.login.user_account]);

  useEffect(() => {
    for (const item of sortedInstalledGames) {
      void ensurePreviewCover(item);
    }
  }, [ensurePreviewCover, sortedInstalledGames]);

  const performUninstallInstalledGame = useCallback(
    async (item: InstalledGameItem, deleteProtonFiles = false) => {
      const gameId = String(item.game_id || "").trim();
      const installPath = String(item.install_path || "").trim();
      const title = String(item.title || gameId || "该游戏");
      if (!installPath) {
        toaster.toast({ title: "DeckyStore", body: "安装路径为空，无法卸载" });
        return;
      }
      if (uninstallingKey) return;

      const key = `${gameId}::${installPath}`;
      setUninstallingKey(key);
      try {
        const result = await uninstallTianyiInstalledGame({
          game_id: gameId,
          install_path: installPath,
          delete_files: true,
          delete_proton_files: deleteProtonFiles,
        });
        if (result.status !== "success") {
          throw new Error(result.message || "卸载失败");
        }
        toaster.toast({
          title: "DeckyStore",
          body: result.data?.proton_files_deleted ? `已卸载：${title}（已删除 Proton 文件）` : `已卸载：${title}`,
        });
        const warning = String(result.data?.warning || "").trim();
        if (warning) {
          toaster.toast({ title: "DeckyStore", body: warning });
        }
        await syncState();
        const needsRestart = Boolean(result.data?.needs_restart);
        if (needsRestart) {
          showRestartSteamPrompt({
            id: `steam-uninstall:${gameId || installPath}`,
            message: `已卸载「${title}」，重启 Steam 后可立即同步库内条目。`,
          });
        }
      } catch (error) {
        toaster.toast({ title: "DeckyStore", body: String(error) });
      } finally {
        setUninstallingKey("");
      }
    },
    [syncState, uninstallingKey],
  );

  const onUninstallInstalledGame = useCallback(
    (item: InstalledGameItem) => {
      const gameId = String(item.game_id || "").trim();
      const installPath = String(item.install_path || "").trim();
      const title = String(item.title || gameId || "该游戏");
      if (!installPath) {
        toaster.toast({ title: "DeckyStore", body: "安装路径为空，无法卸载" });
        return;
      }
      if (uninstallingKey) return;
      showInstalledGameUninstallConfirmDialog({
        title,
        installPath,
        onConfirm: (deleteProtonFiles) => {
          void performUninstallInstalledGame(item, deleteProtonFiles);
        },
      });
    },
    [performUninstallInstalledGame, uninstallingKey],
  );
  const homePanelContextValue = useMemo<HomePanelContextValue>(
    () => ({
      pausingTaskId,
      cancelingTaskId,
      importingSteamTaskId,
      installedTotal: state.installed?.total || 0,
      loggedIn: Boolean(state.login.logged_in),
      loginStatusText,
      onLogin,
      onOpenLibrary,
      onOpenFaq,
      onOpenSettings,
      onOpenScreenOffDownload,
      onOpenRestartSteamForCompletedTasks,
      onUninstallInstalledGame,
      openExeSelectionForTask,
      openingLibrary,
      openingLogin,
      openingScreenOffDownload,
      performPauseToggleTask,
      performCancelTask,
      previewCoverMap,
      screenOffDownload: normalizeScreenOffDownloadState(state.screen_off_download || EMPTY_SCREEN_OFF_DOWNLOAD_STATE),
      sortedInstalledGames,
      uninstallingKey,
      visibleTasks,
      pendingSteamRestartTasks,
    }),
    [
      pausingTaskId,
      cancelingTaskId,
      importingSteamTaskId,
      loginStatusText,
      onLogin,
      onOpenLibrary,
      onOpenFaq,
      onOpenSettings,
      onOpenScreenOffDownload,
      onOpenRestartSteamForCompletedTasks,
      onUninstallInstalledGame,
      openExeSelectionForTask,
      openingLibrary,
      openingLogin,
      openingScreenOffDownload,
      performPauseToggleTask,
      performCancelTask,
      previewCoverMap,
      state.screen_off_download,
      sortedInstalledGames,
      state.installed?.total,
      state.login.logged_in,
      uninstallingKey,
      pendingSteamRestartTasks,
      visibleTasks,
    ],
  );
  const onShowHomeTab = useCallback(
    (tabId: string) => {
      focusDeckyTabRow(contentContainerRef.current, HOME_PANEL_TABS_META);
      setActiveTab(tabId);
      window.requestAnimationFrame(() => {
        resetDeckyTabRowScroll(contentContainerRef.current);
        focusDeckyTabRow(contentContainerRef.current, HOME_PANEL_TABS_META, tabId);
      });
    },
    [],
  );

  if (loading) {
    return (
      <PanelSection>
        <PanelSectionRow>
          <FreedeckLoadingIndicator text="加载中..." size={60} minHeight={120} padding="8px 0" />
        </PanelSectionRow>
      </PanelSection>
    );
  }

  return (
    <HomePanelContext.Provider value={homePanelContextValue}>
      <HomeTabsFrame
        activeTab={activeTab}
        containerRef={contentContainerRef}
        onShowTab={onShowHomeTab}
        tabStabilityCss={tabStabilityCss}
      />
    </HomePanelContext.Provider>
  );
}

export const CLASSIC_SETTINGS = SETTINGS_ROUTE;
export const CLASSIC_LIBRARY = LIBRARY_ROUTE_FULL;
export const CLASSIC_POOL = "/deckystore/classic/pool";
export const ClassicPanel = Content;
let poolQuery = "";
export function searchCommunity(query: string) {
  poolQuery = query.trim();
  Navigation.Navigate(CLASSIC_POOL);
}

function CommunityPage() {
  const [query] = useState(poolQuery);
  useEffect(() => { poolQuery = ""; }, []);
  return <NativeLibraryPage initialMode="resource_pool" initialQuery={query} routeMode="full" routeRequestKey="pool" />;
}

export async function installFromCloud(game_id: string, share_url: string) {
  const response = await prepareTianyiInstall({ game_id, share_url });
  const plan = response.data;
  if (response.status !== "success" || !plan) throw new Error(response.message || "无法读取安装计划");
  if (!plan.can_install) throw new Error("请检查多网盘下载目录、安装目录和剩余空间");
  const result = await startTianyiInstall({
    game_id, share_url: plan.share_url || share_url,
    file_ids: plan.files.map(f => f.file_id).filter(Boolean),
    download_dir: plan.download_dir, install_dir: plan.install_dir,
    steam_app_id: plan.steam_app_id,
  });
  if (result.status !== "success") throw new Error(result.message || "无法创建多网盘任务");
}

export function registerClassic() {
  routerHook.addRoute(CLASSIC_POOL, CommunityPage);
  routerHook.addRoute(SETTINGS_ROUTE, SettingsPage);
  routerHook.addRoute(FAQ_ROUTE, FaqPage);
  routerHook.addRoute(LOGIN_ROUTE, LoginBridgePage);
  routerHook.addRoute(SHOWCASE_ROUTE, ShowcasePage);
  routerHook.addRoute(LIBRARY_ROUTE, LibraryPage);
  routerHook.addRoute(LIBRARY_ROUTE_FULL, LibraryPage);
  routerHook.addRoute(LIBRARY_ROUTE_SEARCH, LibraryPage);
  routerHook.addGlobalComponent(GLOBAL_SCREEN_OFF_OVERLAY_ID, ScreenOffDownloadGlobalOverlay);
  const unpatchLibraryPlaytime = installLibraryPlaytimePatch();
  const unpatchSteamMenuLibraryEntry = installSteamMenuLibraryEntry();
  const unpatchSteamGameContextMenuEntry = installSteamGameContextMenuEntry();
  let uninstallGameActionReporter = () => {};
  try {
    uninstallGameActionReporter = installGlobalGameActionReporter();
  } catch {
    // 忽略全局游戏事件监听初始化失败，避免影响插件主 UI。
  }

  return {
    onDismount() {
      routerHook.removeRoute(CLASSIC_POOL);
      uninstallGameActionReporter();
      unpatchLibraryPlaytime();
      unpatchSteamMenuLibraryEntry();
      unpatchSteamGameContextMenuEntry();
      routerHook.removeRoute(SETTINGS_ROUTE);
      routerHook.removeRoute(FAQ_ROUTE);
      routerHook.removeRoute(LOGIN_ROUTE);
      routerHook.removeRoute(SHOWCASE_ROUTE);
      routerHook.removeRoute(LIBRARY_ROUTE_SEARCH);
      routerHook.removeRoute(LIBRARY_ROUTE_FULL);
      routerHook.removeRoute(LIBRARY_ROUTE);
      routerHook.removeGlobalComponent(GLOBAL_SCREEN_OFF_OVERLAY_ID);
      setGlobalScreenOffDownloadState(EMPTY_SCREEN_OFF_DOWNLOAD_STATE);
    },
  };
}
