import {useRender} from '@base-ui/react/use-render';
import * as React from 'react';

import {Button} from '@shadcn/button/button';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {observeSize} from '@ui/utils/dom/observe-size';
import {ChevronRightIcon, MoreHorizontalIcon} from 'lucide-react';
import {
  Children,
  ComponentProps,
  Dispatch,
  ReactElement,
  RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {Link} from 'react-router';

const MAX_VISIBLE_ITEMS = 10;

/**
 * Displays the path to the current resource using a hierarchy of links.
 */
function BreadcrumbRoot({
  className,
  children,
  ...props
}: React.ComponentProps<'nav'>) {
  // Not using React.Children.toArray because it mutates the key prop.
  const childArray: ReactElement<any>[] = [];
  Children.forEach(children, (child, index) => {
    if (React.isValidElement(child)) {
      if (child.key == null) {
        child = React.cloneElement(child, {key: index});
      }
      childArray.push(child);
    }
  });

  const domRef = useRef(null);
  const listRef = useRef<HTMLOListElement | null>(null);

  let [visibleItems, setVisibleItems] = useValueEffect(childArray.length);

  const updateOverflow = useEffectEvent(() => {
    setVisibleItems(function* () {
      // Measure the full trail first so widening the header restores its links.
      yield childArray.length;
      const list = listRef.current;
      if (!list || !list.clientWidth) return;

      // Separators are children too. Collapse whole ancestors together so a
      // separator cannot be stranded or a visible link duplicated in the menu.
      const items = Array.from(list.children).filter(
        item => item.getClientRects().length > 0,
      );
      if (items.length < 2) return;
      const current = items.at(-1)?.querySelector('[data-slot="breadcrumb-page"]');
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const width = items.reduce(
        (sum, item) => sum + item.getBoundingClientRect().width,
        gap * (items.length - 1),
      );
      if (
        items.length > MAX_VISIBLE_ITEMS ||
        width > list.clientWidth + 1 ||
        (current && current.scrollWidth > current.clientWidth)
      ) {
        yield 1;
      }
    });
  });

  useEffect(() => observeSize(domRef, updateOverflow), []);

  let lastChildren = useRef<typeof children | null>(null);
  useLayoutEffect(() => {
    if (children !== lastChildren.current) {
      lastChildren.current = children;
      updateOverflow();
    }
  });

  let contents = childArray;
  if (childArray.length > visibleItems) {
    // only render links and buttons inside dropdown
    const dropdownBreadcrumbs: ReactElement<any>[] = [];
    childArray.slice(0, -1).forEach(child => {
      const content = child.props.children;
      if (
        content &&
        (content.type === BreadcrumbLink || content.type === BreadcrumbButton)
      ) {
        dropdownBreadcrumbs.push(content);
      }
    });
    let menuItem = (
      <li key="menu" className="shrink-0">
        <Dropdown.Root>
          <Dropdown.Trigger
            render={<Button variant="ghost" size="icon" color="default" />}
          >
            <MoreHorizontalIcon aria-hidden="true" />
            <span className="sr-only"><Trans message="More breadcrumbs" /></span>
          </Dropdown.Trigger>
          <Dropdown.Content>
            {dropdownBreadcrumbs.map((child, index) => {
              if (child.type === BreadcrumbLink) {
                return (
                  <Dropdown.LinkItem
                    key={index}
                    render={<Link to={child.props.to} />}
                  >
                    {child.props.children}
                  </Dropdown.LinkItem>
                );
              }

              return (
                <Dropdown.Item key={index} onClick={child.props.onClick}>
                  {child.props.children}
                </Dropdown.Item>
              );
            })}
          </Dropdown.Content>
        </Dropdown.Root>
      </li>
    );

    if (dropdownBreadcrumbs.length) {
      contents = [menuItem, childArray[childArray.length - 1]];
    }
  }

  return (
    <nav
      aria-label="breadcrumb"
      data-slot="breadcrumb"
      className={cn(
        'w-full min-w-0 truncate text-sm text-muted-foreground',
        className,
      )}
      ref={domRef}
      {...props}
    >
      <ol
        ref={listRef}
        data-slot="breadcrumb-list"
        className="flex min-w-0 flex-nowrap items-center justify-start gap-2 truncate"
      >
        {contents}
      </ol>
    </nav>
  );
}

function BreadcrumbItem({className, ...props}: React.ComponentProps<'li'>) {
  return (
    <li
      data-slot="breadcrumb-item"
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap',
        className,
      )}
      {...props}
    />
  );
}

function BreadcrumbLink({
  className,
  render,
  ...props
}: useRender.ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={cn(
        'cursor-pointer transition-colors hover:text-foreground',
        className,
      )}
    />
  );
}

function BreadcrumbButton(props: ComponentProps<typeof Button>) {
  return <Button {...props} />;
}

function BreadcrumbPage({className, ...props}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="breadcrumb-page"
      role="link"
      aria-disabled="true"
      aria-current="page"
      className={cn('text-foreground', className)}
      {...props}
    />
  );
}

function BreadcrumbSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<'li'>) {
  return (
    <li
      data-slot="breadcrumb-separator"
      role="presentation"
      aria-hidden="true"
      className={cn('shrink-0 [&>svg]:size-font', className)}
      {...props}
    >
      {children ?? <ChevronRightIcon className="rtl:rotate-180" />}
    </li>
  );
}

// This hook works like `useState`, but when setting the value, you pass a generator function
// that can yield multiple values. Each yielded value updates the state and waits for the next
// layout effect, then continues the generator. This allows sequential updates to state to be
// written linearly.
type SetValueAction<S> = (prev: S) => Generator<any, void, unknown>;
function useValueEffect<S>(
  defaultValue: S | (() => S),
): [S, Dispatch<SetValueAction<S>>] {
  let [value, setValue] = useState(defaultValue);
  // Keep an up to date copy of value in a ref so we can access the current value in the generator.
  // This allows us to maintain a stable queue function.
  let currValue = useRef(value);
  let effect: RefObject<Generator<S> | null> = useRef<Generator<S> | null>(
    null,
  );

  // Store the function in a ref so we can always access the current version
  // which has the proper `value` in scope.
  let nextRef = useRef(() => {
    if (!effect.current) {
      return;
    }
    // Run the generator to the next yield.
    let newValue = effect.current.next();

    // If the generator is done, reset the effect.
    if (newValue.done) {
      effect.current = null;
      return;
    }

    // If the value is the same as the current value,
    // then continue to the next yield. Otherwise,
    // set the value in state and wait for the next layout effect.
    if (currValue.current === newValue.value) {
      nextRef.current();
    } else {
      setValue(newValue.value);
    }
  });

  useLayoutEffect(() => {
    currValue.current = value;
    // If there is an effect currently running, continue to the next yield.
    if (effect.current) {
      nextRef.current();
    }
  });

  let queue = useCallback(
    (fn: SetValueAction<S>) => {
      effect.current = fn(currValue.current);
      nextRef.current();
    },
    [nextRef],
  );

  return [value, queue];
}

export const Breadcrumb = Object.assign(BreadcrumbRoot, {
  Root: BreadcrumbRoot,
  Button: BreadcrumbButton,
  Item: BreadcrumbItem,
  Link: BreadcrumbLink,
  Page: BreadcrumbPage,
  Separator: BreadcrumbSeparator,
});
