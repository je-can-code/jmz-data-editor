import React, {
  ChangeEvent,
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FixedSizeList, ListChildComponentProps } from "react-window";
import {
  Box,
  IconButton,
  InputAdornment,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  TextField,
} from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import {
  ChevronLeft,
  ChevronRight,
  Close,
  DoubleArrow,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { IconSetSprite } from "@presentation/components/icons/IconSetSprite.tsx";
import { RowToolsBar } from '@presentation/components/board/RowToolsBar.tsx';
import { RowToolsMenu } from '@presentation/components/board/RowToolsMenu.tsx';
import type { RowToolsHandle } from '@presentation/hooks/useListRows.ts';
import { useRowDrag } from '@presentation/hooks/useRowDrag.ts';
import { dragRowSx, RowGrip } from '@presentation/components/board/RowGrip.tsx';
import { RowDrag } from '@services/rows/RowDrag.ts';

/**
 * Standard sidebar list-column shell: grows with {@link EditorBoardSplitLayout}, constrains height for react-window.
 */
export const VIRTUALIZED_SIDEBAR_LIST_REGION_SX: SxProps<Theme> = {
  flex: 1,
  minHeight: 0,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  width: "100%",
  boxSizing: "border-box",
};

//region VirtualizedSidebarList

/**
 * One virtualized sidebar row: empty slot or selectable entry with optional icon sprite.
 */
type VirtualizedSidebarRow =
  | {
      type: "spacer";
    }
  | {
      type: "item";
      label: string;
      /**
       * When set, shows {@link IconSetSprite}; when omitted, a blank 20px cell keeps column alignment.
       */
      iconIndex?: number;
      title?: string;
      labelSx?: SxProps<Theme>;
      listItemButtonSx?: SxProps<Theme>;
      /**
       * What the search box matches against, when it should match more than the label: the SDP panels' list shows
       * a panel's name, but finds it by its key too.
       */
      searchText?: string;
    };

type VirtualizedSidebarListProps = {
  /**
   * Number of rows (including spacers) passed to react-window.
   */
  itemCount: number;
  /**
   * Fixed row height in pixels.
   */
  itemSize: number;
  /**
   * Scroll viewport height in pixels.
   */
  listHeight: number;
  /**
   * Minimum label width in monospace {@code ch} (parent column should use {@link virtualizedSidebarColumnWidth}).
   */
  labelMinCh: number;
  selectedIndex: number;
  /**
   * Resolves each index to a spacer or item row.
   */
  getRow: (index: number) => VirtualizedSidebarRow;
  onSelectIndex: (index: number) => void;
  listWrapperRef: React.RefObject<HTMLDivElement | null>;
  /**
   * When true, applies {@link VIRTUALIZED_SIDEBAR_LIST_REGION_SX} on the root so the list column
   * stretches under {@link EditorBoardSplitLayout}; {@link listHeight} is only used until measured.
   */
  fillContainer?: boolean;
  /**
   * When true, renders a search bar above the list with prev/next navigation.
   * Search matches against each item row's {@link VirtualizedSidebarRow.label}.
   */
  searchable?: boolean;
  /**
   * Label shown inside the search field. Defaults to {@code "Search"}.
   */
  searchLabel?: string;
  /**
   * When set, the list carries the list tools (see {@link useListRows}): Shift-click runs, the right-click menu, the
   * bar of actions under the rows, Del to clear, the arrow keys, and scrolling to whatever row the tools select.
   */
  rowTools?: RowToolsHandle;
};

const VirtualizedSidebarList = forwardRef<FixedSizeList, VirtualizedSidebarListProps>(
  (props, ref) =>
  {
    const {
      itemCount,
      itemSize,
      listHeight,
      labelMinCh,
      selectedIndex,
      getRow,
      onSelectIndex,
      listWrapperRef,
      fillContainer = false,
      searchable = false,
      searchLabel = 'Search',
      rowTools,
    } = props;

    const listColumnRef = useRef<HTMLDivElement>(null);
    const listAreaRef = useRef<HTMLDivElement>(null);
    const internalListRef = useRef<FixedSizeList>(null);

    // the element react-window scrolls, which a drag measures its gap against and scrolls along near its edges.
    const listOuterRef = useRef<HTMLDivElement | null>(null);

    // drag rows by their grip on a list whose rows can move. every row is one height, so the gap under the pointer
    // is a matter of arithmetic on how far down the scrolled list it is, rows drawn or not.
    const drag = useRowDrag({
      rowTools,
      rowCount: itemCount,
      listElement: () => listOuterRef.current,
      gapAt: (clientY) =>
      {
        const element = listOuterRef.current;
        if (element === null)
        {
          return 0;
        }

        const offsetY = clientY - element.getBoundingClientRect().top + element.scrollTop;
        return RowDrag.gapForFixedRows(offsetY, itemSize, itemCount);
      },
    });

    const [ listViewportWidthPx, setListViewportWidthPx ] = useState(320);
    const [ listViewportHeightPx, setListViewportHeightPx ] = useState(listHeight);
    const [ searchTerm, setSearchTerm ] = useState('');

    useLayoutEffect(() =>
    {
      const outerEl = listColumnRef.current;
      if (!outerEl)
      {
        return;
      }

      const measure = () =>
      {
        const w = Math.floor(outerEl.clientWidth);
        if (w > 0)
        {
          setListViewportWidthPx(w);
        }

        if (fillContainer)
        {
          // When searchable, measure the inner list area so the search bar height is excluded.
          const heightEl = listAreaRef.current ?? outerEl;
          const h = Math.floor(heightEl.clientHeight);
          if (h > 0)
          {
            setListViewportHeightPx(h);
          }
        }
      };

      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(outerEl);
      if (listAreaRef.current && listAreaRef.current !== outerEl)
      {
        ro.observe(listAreaRef.current);
      }
      return () =>
      {
        ro.disconnect();
      };
    }, [ fillContainer ]);

    const resolvedListHeight = fillContainer
      ? Math.max(1, listViewportHeightPx > 0
        ? listViewportHeightPx
        : listHeight)
      : listHeight;

    // Searches forward (direction=1) or backward (direction=-1) from startIndex.
    const findMatchIndex = useCallback((
      startIndex: number,
      term: string,
      direction: 1 | -1
    ): number =>
    {
      const query = term.trim().toLowerCase();
      if (query === '' || itemCount === 0)
      {
        return -1;
      }
      for (let step = 1; step <= itemCount; step++)
      {
        const idx = (startIndex + direction * step + itemCount) % itemCount;
        const row = getRow(idx);
        if (row.type === 'item' && (row.searchText ?? row.label).toLowerCase().includes(query))
        {
          return idx;
        }
      }
      return -1;
    }, [ itemCount, getRow ]);

    const jumpTo = useCallback((idx: number) =>
    {
      internalListRef.current?.scrollToItem(idx, 'auto');
      onSelectIndex(idx);
    }, [ onSelectIndex ]);

    // scroll to whatever row the list tools last selected: a new row, a moved run, a link, an arrow key.
    // the revision says when to scroll; the ref says where, as it stands at that moment.
    const scrollRevision = rowTools?.scrollTarget.revision ?? 0;
    const scrollIndexRef = useRef(-1);
    scrollIndexRef.current = rowTools?.scrollTarget.index ?? -1;
    useEffect(() =>
    {
      if (scrollIndexRef.current >= 0)
      {
        internalListRef.current?.scrollToItem(scrollIndexRef.current, 'smart');
      }
    }, [ scrollRevision ]);

    const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) =>
    {
      const term = e.target.value;
      setSearchTerm(term);
      if (term.trim() === '')
      {
        return;
      }
      const idx = findMatchIndex(-1, term, 1);
      if (idx !== -1)
      {
        jumpTo(idx);
      }
    };

    const handleSearchPrev = () =>
    {
      const idx = findMatchIndex(selectedIndex, searchTerm, -1);
      if (idx !== -1)
      {
        jumpTo(idx);
      }
    };

    const handleSearchNext = () =>
    {
      const idx = findMatchIndex(selectedIndex, searchTerm, 1);
      if (idx !== -1)
      {
        jumpTo(idx);
      }
    };

    /**
     * The marker at the start of a row: a green double arrow on the row the board shows, a plain one on the other rows
     * of a run, so a run reads the same on every list, and an arrow on the rest.
     * @param {number} index The row.
     * @param {boolean} isRowSelected Whether the row is part of the selection.
     * @returns {React.JSX.Element} The marker.
     */
    const renderRowMarker = (index: number, isRowSelected: boolean) =>
    {
      if (selectedIndex === index)
      {
        return <DoubleArrow color={"success"} fontSize={"small"}/>;
      }

      if (isRowSelected)
      {
        return <DoubleArrow fontSize={"small"}/>;
      }

      return <KeyboardArrowRight color={"warning"} fontSize={"small"}/>;
    };

    const renderRow = (rowProps: ListChildComponentProps) =>
    {
      const {
        index,
        style,
      } = rowProps;
      const row = getRow(index);

      if (row.type === "spacer")
      {
        return (
          <div
            key={index}
            style={style}
          />
        );
      }

      const titleAttr = row.title !== undefined
        ? row.title
        : row.label;

      // highlight every row of a copy and paste run, not only the row the board shows.
      const isRowSelected = rowTools === undefined
        ? selectedIndex === index
        : rowTools.isSelected(index);

      return (
        <ListItem
          dense
          disableGutters
          key={index}
          data-row-index={index}
          sx={{
            alignItems: "stretch",
            py: 0,
          }}
          style={{
            ...style,
            paddingTop: 0,
            paddingBottom: 0,
          }}
        >
          <ListItemButton
            dense
            title={titleAttr}
            sx={
              [
                {
                  width: "100%",
                  height: "100%",
                  boxSizing: "border-box",
                  paddingLeft: "0px",
                  paddingTop: 0,
                  paddingBottom: 0,
                  minWidth: 0,
                  minHeight: 0,
                  alignItems: "center",
                  overflowX: "hidden",
                  overflowY: "hidden",
                },
                ...(row.listItemButtonSx !== undefined
                  ? [ row.listItemButtonSx ]
                  : []),
                dragRowSx(drag, index, itemCount),
              ] as SxProps<Theme>
            }
            selected={isRowSelected}
            onMouseDown={(e) =>
            {
              e.preventDefault();
            }}
            tabIndex={-1}
            onClick={(event) =>
            {
              // let copy and paste decide the run of selected rows too, when it is on.
              if (rowTools === undefined)
              {
                onSelectIndex(index);
                return;
              }

              rowTools.onRowClick(index, event);
            }}
            onContextMenu={rowTools === undefined
              ? undefined
              : (event) => rowTools.onRowContextMenu(index, event)}
          >
            {drag.enabled
              ? <RowGrip {...drag.gripProps(index)}/>
              : null}
            <ListItemIcon sx={{
              minWidth: "22px",
              py: 0,
            }}>
              {renderRowMarker(index, isRowSelected)}
            </ListItemIcon>
            <ListItemIcon
              sx={{
                minWidth: "24px",
                marginRight: "4px",
                py: 0,
              }}
            >
              {(row.iconIndex !== undefined)
                ? (
                  <IconSetSprite
                    iconIndex={row.iconIndex}
                    sizePx={20}
                  />
                )
                : (
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      flexShrink: 0,
                      boxSizing: "border-box",
                    }}
                  />
                )}
            </ListItemIcon>
            <ListItemText
              primary={row.label}
              sx={{
                flex: "1 1 auto",
                minWidth: `${labelMinCh}ch`,
                overflow: "hidden",
              }}
              primaryTypographyProps={{
                noWrap: true,
                sx: [
                  {
                    fontSize: 16,
                    fontFamily: "monospace",
                    lineHeight: 1.2,
                    textOverflow: "ellipsis",
                    overflow: "hidden",
                  },
                  ...(row.labelSx !== undefined
                    ? [ row.labelSx ]
                    : []),
                ] as SxProps<Theme>,
              }}
            />
          </ListItemButton>
        </ListItem>
      );
    };

    return (
      <Box
        ref={listColumnRef}
        sx={{
          width: "100%",
          overflow: "hidden",
          ...(fillContainer
            ? VIRTUALIZED_SIDEBAR_LIST_REGION_SX
            : {}),
        }}
      >
        {searchable && (
          <Stack
            direction={'row'}
            spacing={0.5}
            alignItems={'center'}
            sx={{ px: 0.5, pt: 0.5, pb: 0.5, flexShrink: 0 }}
          >
            <IconButton
              size={'small'}
              onClick={handleSearchPrev}
              disabled={searchTerm.trim() === ''}
              tabIndex={-1}
              title={'Previous match'}
            >
              <ChevronLeft fontSize={'small'}/>
            </IconButton>
            <TextField
              size={'small'}
              label={searchLabel}
              value={searchTerm}
              onChange={handleSearchChange}
              fullWidth
              slotProps={{
                input: {
                  endAdornment: searchTerm.length > 0
                    ? (
                      <InputAdornment position={'end'}>
                        <IconButton
                          size={'small'}
                          edge={'end'}
                          onClick={() => setSearchTerm('')}
                          tabIndex={-1}
                        >
                          <Close fontSize={'small'}/>
                        </IconButton>
                      </InputAdornment>
                    )
                    : null,
                },
              }}
            />
            <IconButton
              size={'small'}
              onClick={handleSearchNext}
              disabled={searchTerm.trim() === ''}
              tabIndex={-1}
              title={'Next match'}
            >
              <ChevronRight fontSize={'small'}/>
            </IconButton>
          </Stack>
        )}

        <Box
          ref={listAreaRef}
          sx={{
            overflow: 'hidden',
            width: '100%',
            ...(fillContainer
              ? { flex: 1, minHeight: 0 }
              : {}),
            ...(rowTools !== undefined
              ? { cursor: 'context-menu' }
              : {}),
          }}
        >
          {/* the list tools' keys: Del clears the selection, and the arrows move it. */}
          <div
            ref={listWrapperRef}
            tabIndex={0}
            role={"listbox"}
            onKeyDown={rowTools?.onListKeyDown}
            style={{
              outline: "none",
              width: "100%",
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            {/* @ts-ignore react-window width */}
            <FixedSizeList
              ref={(instance) =>
              {
                internalListRef.current = instance;
                if (typeof ref === 'function')
                {
                  ref(instance);
                }
                else if (ref !== null && ref !== undefined)
                {
                  (ref as React.MutableRefObject<FixedSizeList | null>).current = instance;
                }
              }}
              outerRef={listOuterRef}
              height={resolvedListHeight}
              width={listViewportWidthPx}
              itemSize={itemSize}
              overscanCount={5}
              itemCount={itemCount}
            >
              {renderRow}
            </FixedSizeList>
          </div>
        </Box>

        {rowTools !== undefined && (
          <>
            <RowToolsBar {...rowTools.bar}/>
            <RowToolsMenu {...rowTools.menu}/>
          </>
        )}
      </Box>
    );
  },
);

VirtualizedSidebarList.displayName = "VirtualizedSidebarList";

type VirtualizedSidebarListRegionProps = {
  children: React.ReactNode;
};

/**
 * Flex shell for a sidebar slot that is not only {@link VirtualizedSidebarList} (e.g. list or placeholder button).
 * Uses the same layout rules as {@link VirtualizedSidebarList} with {@code fillContainer}.
 *
 * @param props.children Region content.
 * @returns MUI {@link Box} wrapper.
 */
const VirtualizedSidebarListRegion = (props: VirtualizedSidebarListRegionProps) =>
{
  return (
    <Box sx={VIRTUALIZED_SIDEBAR_LIST_REGION_SX}>
      {props.children}
    </Box>
  );
};

VirtualizedSidebarListRegion.displayName = "VirtualizedSidebarListRegion";

/**
 * CSS width for the sidebar column: {@code iconRowPx} + {@code labelMinCh} in {@code ch}.
 *
 * @param iconRowPx Left chrome in pixels.
 * @param labelMinCh Label track in {@code ch}.
 * @returns {@code calc(...)} string for MUI {@code sx.width}.
 */
function virtualizedSidebarColumnWidth(iconRowPx: number, labelMinCh: number): string
{
  return `calc(${iconRowPx}px + ${labelMinCh}ch)`;
}

const VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX = 102;

const VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH = 30;

const VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE = 32;

const VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT = 960;

export {
  VirtualizedSidebarList,
  VirtualizedSidebarListRegion,
  virtualizedSidebarColumnWidth,
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
};
export type {
  VirtualizedSidebarListProps,
  VirtualizedSidebarListRegionProps,
  VirtualizedSidebarRow,
};

//endregion VirtualizedSidebarList
